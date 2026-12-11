import { Injectable, Logger } from '@nestjs/common';

export interface ForecastDay {
  date: string;
  units: number;
}

export interface ModelRef {
  name: string;
  version: string;
}

export interface ForecastAnswer {
  forecast: ForecastDay[];
  model: ModelRef;
  simulated: boolean;
}

export interface DeliveryAnswer {
  transit_days: number;
  transit_days_upper: number;
  total_days: number;
  total_days_upper: number;
  model: ModelRef;
  simulated: boolean;
}

/** The service did not answer, or answered with an error: the caller shows a plain sentence, never the cause. */
export class MlUnavailableError extends Error {}

type Fetcher = typeof fetch;

/**
 * The port to the ML service (`services/ml`, on the internal network). It only calls `POST /forecast` and
 * `POST /delivery/estimate`; `ML_URL` says where it is, and without it every call says the service is not
 * configured. Answers carry the version of the model that gave them, which the tools write to the audit log.
 */
@Injectable()
export class MlClient {
  private readonly logger = new Logger(MlClient.name);

  constructor(
    private readonly env: NodeJS.ProcessEnv = process.env,
    private readonly fetcher: Fetcher = fetch,
  ) {}

  get configured(): boolean {
    return !!this.env.ML_URL?.trim();
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const base = this.env.ML_URL?.trim();
    if (!base) throw new MlUnavailableError('The ML service is not configured');
    const timeout = Number(this.env.ML_TIMEOUT_MS) || 8000;
    try {
      const response = await this.fetcher(
        `${base.replace(/\/+$/, '')}${path}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeout),
        },
      );
      if (!response.ok) {
        this.logger.warn(
          `The ML service answered ${response.status} on ${path}`,
        );
        throw new MlUnavailableError(
          `The ML service answered ${response.status}`,
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof MlUnavailableError) throw error;
      this.logger.warn(`The ML service could not be reached: ${String(error)}`);
      throw new MlUnavailableError('The ML service could not be reached');
    }
  }

  forecast(request: {
    history: number[];
    lastDate: string;
    horizon: number;
  }): Promise<ForecastAnswer> {
    return this.post('/forecast', {
      history: request.history,
      last_date: request.lastDate,
      horizon: request.horizon,
    });
  }

  estimateDelivery(request: {
    state?: string;
    distanceKm?: number;
    weightKg?: number;
    weekday: number;
    month: number;
    express?: boolean;
    handlingDays: number;
  }): Promise<DeliveryAnswer> {
    return this.post('/delivery/estimate', {
      state: request.state,
      distance_km: request.distanceKm,
      weight_kg: request.weightKg,
      weekday: request.weekday,
      month: request.month,
      express: request.express ?? false,
      handling_days: request.handlingDays,
    });
  }
}
