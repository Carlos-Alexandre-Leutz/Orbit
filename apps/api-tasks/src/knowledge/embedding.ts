import { createHash } from 'node:crypto';

/** The number of numbers in a vector: the column of the table is `vector(256)`. */
export const EMBEDDING_DIMENSIONS = 256;

/** Turns text into vectors. Two vectors are only comparable when the same `id` made them. */
export abstract class EmbeddingProvider {
  /** Names the model and its settings, such as `hashing-256-v1`; stored with every vector. */
  abstract readonly id: string;
  abstract embed(texts: string[]): Promise<number[][]>;
}

const normalize = (vector: number[]): number[] => {
  const length = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  return length === 0 ? vector : vector.map((v) => v / length);
};

/** Lower case, without accents, only letters and digits. */
export function tokenize(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1);
}

/** A crude stem: the plural and a few endings, so "mugs" meets "mug" and "shipping" meets "ship". */
export function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'you', 'your', 'are', 'can', 'how', 'does',
  'what', 'when', 'this', 'that', 'have', 'has', 'any', 'from', 'will', 'its',
  'not', 'but', 'all', 'our', 'out', 'get', 'was', 'there', 'they', 'their',
  'where', 'which', 'would', 'about', 'into', 'than', 'then', 'also', 'much',
]); // prettier-ignore

/**
 * The embedding used when there is no model key: words and pairs of words hashed into 256 buckets (the
 * "hashing trick"), weighted by how often they occur, then scaled to length 1. It finds text that SHARES WORDS
 * with the question, so it is a lexical search wearing a vector's clothes, not a semantic one: "cheap" will not
 * find "affordable". It is deterministic, needs nothing and works offline, which is why the pipeline and its
 * tests run on it. The retrieval report says so.
 */
export class HashingEmbeddingProvider extends EmbeddingProvider {
  readonly id = `hashing-${EMBEDDING_DIMENSIONS}-v1`;

  embed(texts: string[]): Promise<number[][]> {
    return Promise.resolve(texts.map((text) => this.one(text)));
  }

  private one(text: string): number[] {
    const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
    const words = tokenize(text)
      .filter((w) => !STOP_WORDS.has(w))
      .map(stem);
    const features = [
      ...words,
      ...words.slice(1).map((w, i) => `${words[i]} ${w}`),
    ];
    for (const feature of features) {
      const digest = createHash('sha256').update(feature).digest();
      const bucket = digest.readUInt16BE(0) % EMBEDDING_DIMENSIONS;
      const sign = digest[2]! % 2 === 0 ? 1 : -1;
      // A pair of words counts a little less than a single word.
      vector[bucket]! += sign * (feature.includes(' ') ? 0.7 : 1);
    }
    return normalize(vector.map((v) => Math.sign(v) * Math.sqrt(Math.abs(v))));
  }
}

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta';

/**
 * The Gemini embedding adapter (REST, `batchEmbedContents`), asking for 256 numbers so it fits the column.
 * It follows the public documentation and has **never run against the real API**: there is no key in this
 * project yet. The first real call may need adjustments.
 */
export class GeminiEmbeddingProvider extends EmbeddingProvider {
  readonly id: string;

  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-embedding-001',
    private readonly http: typeof fetch = fetch,
  ) {
    super();
    this.id = `${model}-${EMBEDDING_DIMENSIONS}`;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await this.http(
      `${GEMINI_API}/models/${encodeURIComponent(this.model)}:batchEmbedContents`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          requests: texts.map((text) => ({
            model: `models/${this.model}`,
            content: { parts: [{ text }] },
            outputDimensionality: EMBEDDING_DIMENSIONS,
          })),
        }),
      },
    );
    if (!response.ok) {
      throw new Error(`The embedding service answered ${response.status}`);
    }
    const data = (await response.json()) as {
      embeddings?: { values?: number[] }[];
    };
    const vectors = (data.embeddings ?? []).map((e) => e.values ?? []);
    if (
      vectors.length !== texts.length ||
      vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)
    ) {
      throw new Error('The embedding service answered in an unexpected shape');
    }
    // A shortened vector is not unit length, and cosine search expects it to be.
    return vectors.map(normalize);
  }
}

/** Gemini when `EMBEDDING_PROVIDER=gemini` and `GEMINI_API_KEY` are set; otherwise the offline hashing one. */
export function createEmbeddingProvider(
  env: NodeJS.ProcessEnv = process.env,
): EmbeddingProvider {
  const key = env.GEMINI_API_KEY?.trim();
  if (env.EMBEDDING_PROVIDER === 'gemini' && key) {
    return new GeminiEmbeddingProvider(key);
  }
  return new HashingEmbeddingProvider();
}

export function cosine(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}
