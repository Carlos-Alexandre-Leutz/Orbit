import 'reflect-metadata';
import { IsString } from 'class-validator';
import { createStoreTools } from './store-tools';
import { ToolInputError } from './tool';
import { parseInput } from './tool-input';

class NoInput {}
class WithName {
  @IsString() name: string;
}

describe('parseInput', () => {
  it('accepts an empty object for a tool that takes no input', () => {
    expect(parseInput(NoInput, {})).toEqual({});
  });

  it('still refuses a field the tool does not declare', () => {
    expect(() => parseInput(NoInput, { storeId: 'other' })).toThrow(
      ToolInputError,
    );
  });

  it('refuses what is not an object', () => {
    for (const bad of [null, 'x', [], 3]) {
      expect(() => parseInput(NoInput, bad)).toThrow(ToolInputError);
    }
  });

  it('validates a declared field and refuses an extra one', () => {
    expect(parseInput(WithName, { name: 'a' }).name).toBe('a');
    expect(() => parseInput(WithName, {})).toThrow(ToolInputError);
    expect(() => parseInput(WithName, { name: 'a', extra: 1 })).toThrow(
      ToolInputError,
    );
  });

  it('lets the store chat call store.info, which takes no input', () => {
    const tools = createStoreTools({ products: {}, stores: {} } as never);
    const info = tools.find((t) => t.name === 'store.info')!;
    expect(info.parse({})).toEqual({});
    expect(info.parse(undefined)).toEqual({});
  });
});
