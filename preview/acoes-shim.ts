// Na prévia estática não existe servidor: as ações só avisam.
export async function salvarVeiculo() {
  return { ok: false as const, erro: "A edição não funciona na prévia." };
}
export async function sair() {}
