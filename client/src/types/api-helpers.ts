// Small helpers to read a type out of the generated src/types/api.ts.
// api.ts describes every route as: paths[url][method].responses[status].content['application/json']
// Example: ApiResponse<'/api/me/progress', 'get'> = the JSON the server answers with 200.

import type { paths } from './api'

type Method = 'get' | 'post' | 'put' | 'delete'

// the JSON body inside one response (or request body) of api.ts
type JsonBody<T> = T extends { content: { 'application/json': infer Body } } ? Body : never

// the JSON answer of a route, for one status code (200 by default)
export type ApiResponse<Path extends keyof paths, M extends Method, Status extends number = 200> =
  paths[Path][M] extends { responses: infer Responses }
    ? Status extends keyof Responses
      ? JsonBody<Responses[Status]>
      : never
    : never

// the JSON body a route expects
export type ApiRequestBody<Path extends keyof paths, M extends Method> =
  paths[Path][M] extends { requestBody?: infer Body } ? JsonBody<NonNullable<Body>> : never
