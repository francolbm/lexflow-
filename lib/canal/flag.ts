export function isCanalLacunasFlagOn(flag: string | undefined = process.env.NEXT_PUBLIC_FEATURE_CANAL_LACUNAS): boolean {
  return flag === 'true'
}
