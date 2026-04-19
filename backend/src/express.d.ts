import 'express';

declare module 'express' {
  interface Request {
    user: { id: string; name?: string };
  }
}

declare module 'express-serve-static-core' {
  interface ParamsDictionary {
    [key: string]: string;
  }
}
