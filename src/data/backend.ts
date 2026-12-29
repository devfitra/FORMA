import type { Mutation, Snapshot } from '../domain/types';

export interface User { id: string; email: string }
export interface Backend {
  readonly mode: 'demo' | 'cloud';
  currentUser(): Promise<User | null>;
  signUp(email: string, password: string, name: string): Promise<User | 'confirm_email'>;
  signIn(email: string, password: string): Promise<User>;
  /** Hanya tersedia di mode cloud; halaman akan berpindah ke Google. */
  signInWithGoogle?(): Promise<void>;
  signOut(): Promise<void>;
  /** Reset kata sandi lewat email; hanya mode cloud. */
  requestPasswordReset?(email: string): Promise<void>;
  updatePassword?(password: string): Promise<void>;
  load(): Promise<Snapshot>;
  /** Idempoten terhadap mutation_id. */
  mutate(m: Mutation): Promise<void>;
  deleteAccount(): Promise<void>;
}
/** Server tidak terjangkau: hasil mutasi belum pasti, aman diulang dengan id sama. */
export class UncertainError extends Error {}
