/** Loose translator type for plain (non-React) helpers. Pass `t` from useTranslations('Ns') (client) or getTranslations('Ns') (server). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Tr = (key: any, values?: any) => string
