import { useLocation, useNavigate, useSearchParams } from 'react-router'

/** A drawer that lives in the URL: Back closes it, and its address can be shared. */
export function useSheet(name: string) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const without = (p: URLSearchParams) => {
    p.delete(name)
    return p
  }
  return {
    value: params.get(name),
    open: (value: string) => setParams((p) => { p.set(name, value); return p }, { state: { sheet: true }, preventScrollReset: true }),
    close: () => ((location.state as { sheet?: boolean } | null)?.sheet ? void navigate(-1) : setParams(without, { replace: true, preventScrollReset: true })),
  }
}
