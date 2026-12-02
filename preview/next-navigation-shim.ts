// Na prévia estática não existe servidor Next: o "refresh" não faz nada.
export function useRouter() {
  return { refresh() {} };
}
