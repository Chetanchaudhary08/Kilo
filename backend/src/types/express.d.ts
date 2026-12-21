import type { UserDoc } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      /** Normalized (upper-case) squad code from x-squad-code, set by requireSquad. */
      squadCode?: string;
      /** Authenticated profile, set by requireUser. */
      user?: UserDoc;
    }
  }
}

export {};
