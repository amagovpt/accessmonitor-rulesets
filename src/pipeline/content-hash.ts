import xxhash from 'xxhash-wasm';

type Hasher = (text: string) => string;

let hasher: Promise<Hasher> | undefined;

// A browser CSP may block WebAssembly: the hash is then empty and the evaluation goes on
const loadHasher = async (): Promise<Hasher> => {
  try {
    const { h64ToString } = await xxhash();
    return (text) => h64ToString(text);
  } catch {
    return () => '';
  }
};

export async function contentHash(text: string): Promise<string> {
  hasher ??= loadHasher();
  return (await hasher)(text);
}
