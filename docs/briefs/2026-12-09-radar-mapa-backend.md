# Brief Codex: Radar no mapa (backend) · 2026-12-09

## Contexto (3 linhas)
O Radar de Prospecção mora no portfolio-mf: leads em `radar_leads.dados` (jsonb, contrato em `shared/radar/tipos.ts`), gravados pelos scripts `pnpm radar:*` com a service role (`scripts/radar/armazem.ts`).
O Claude vai fazer no painel um radar visual que varre o mapa de Fortaleza e acende os leads; para isso cada lead precisa de coordenadas.
O Matheus também abriu dois nichos novos: lojas de veículos que precisam de tráfego pago e odontologias que precisam de sistema de agendamento.

## Tarefa (1 frase)
Dar coordenadas aos leads (campo novo `local`, preenchido pelo `radar:maps` e por um script novo `radar:geo`) e aceitar os serviços `trafego-pago` e `sistema-agendamento`.

## Contrato (decidido; copiar exatamente)
Em `shared/radar/tipos.ts`:
```ts
export type Servico =
  | "site" | "landing-page" | "pagina-de-vendas" | "vsl" | "catalogo" | "loja-online"
  | "trafego-pago" | "sistema-agendamento";

/** Onde fica o negócio. Opcional: lead sem `local` aparece fora do mapa. */
export type LocalLead = {
  lat: number;
  lng: number;
  endereco?: string;
  bairro?: string;
  /** De onde veio a coordenada. */
  fonte: "maps" | "nominatim" | "manual";
};
// em Lead, depois de `google?`:
  local?: LocalLead;
```
Em `shared/radar/criterios.ts`, `SERVICOS` ganha `"trafego-pago": "Tráfego pago"` e `"sistema-agendamento": "Sistema de agendamento"`.

## Arquivos
1. `shared/radar/tipos.ts` e `shared/radar/criterios.ts`: o contrato acima.
2. `shared/radar/validar.ts`: `local` entra em `CAMPOS`; se vier, valida objeto, `lat` e `lng` números finitos dentro do Brasil (lat -34 a 6, lng -74 a -28), `endereco` e `bairro` texto opcional até 200 caracteres, `fonte` num dos três valores. Lead sem `local` continua válido.
3. `scripts/radar/maps.ts`: o `Candidato` ganha `lat?: number` e `lng?: number`, lidos das colunas `latitude` e `longitude` do CSV completo do kit (o CSV em `.engine/data/<id>.csv` tem essas colunas; o `results-*.csv` não tem). Descubra como o script obtém o CSV hoje e garanta as coordenadas sem quebrar o `--csv` (se o CSV passado não tiver as colunas, fica sem coordenada). A saída `--json` traz `lat` e `lng`; a tabela pode ficar como está.
4. `scripts/radar/geo.ts` (novo) e `package.json` (`"radar:geo": "node --env-file-if-exists=.env.local scripts/radar/geo.ts"`), no mesmo estilo dos outros scripts (`parseArgs`, `usarDono`, `comTrava` para gravar):
   - `pnpm radar:geo` (padrão, só lê): lista os leads sem `local` e, para cada um, tenta achar a coordenada e mostra uma tabela `id | nome | lat,lng | fonte | confiança | endereço`. Não grava.
   - Como achar, em ordem: (a) rodar o kit do Google Maps (mesmo jeito que o `maps.ts` roda, reaproveitar a função) com a busca `"<nome> <cidade> <UF>"`, profundidade 1, e aceitar o primeiro resultado cujo nome bata com o do lead (função pura `mesmoNegocio(nomeLead, tituloMaps, telefoneLead?, telefoneMaps?)`: telefone igual pelos 8 últimos dígitos, ou sobreposição de palavras normalizadas sem acento e sem palavras vazias de pelo menos 60%); (b) se não achar, Nominatim (`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=...`) com `User-Agent: mf-radar/1.0`, no máximo 1 pedido por segundo, só aceitando resultado na cidade do lead. Confiança: `alta` (telefone igual), `media` (nome), `baixa` (Nominatim).
   - `--gravar`: grava `local` em cada lead achado com confiança alta ou média (baixa só com `--aceitar-baixa`), lendo e salvando pela trava do armazém, sem tocar em nenhum outro campo do lead (nem pontuação, nem critérios). Imprime quantos gravou.
   - `--manual <id> <lat> <lng> [--endereco "..."] [--bairro "..."]`: grava `local` com `fonte: "manual"` num lead (valida antes).
   - `--so <id>`: limita a um lead. `--limite <n>`: no máximo n leads por rodada (padrão 30).
   - `--ajuda`.
5. Testes (vitest, ao lado dos outros): `validar` com `local` válido, fora do Brasil e com `fonte` inválida; serviços novos aceitos; `mesmoNegocio` (telefone, nome com acento e "Ltda", nomes diferentes); leitura de `latitude`/`longitude` no CSV do `maps.ts` (fixture pequena). Nada de rede nos testes.

## Regras
- Não mexer em `client/`, em `supabase/` nem na régua de pontuação.
- **Não rodar `--gravar` nem nada que escreva no Supabase.** Pode rodar `pnpm radar:geo -- --so <id>` só leitura se o kit estiver de pé; se não estiver, não precisa.
- **Não commitar.** Deixe os arquivos no disco; o Claude revisa e commita.
- Rodar e deixar passando: `pnpm check` e `pnpm test -- scripts/radar shared/radar`.
- Texto para humanos em PT-BR, sem o travessão "—".

## Prova ao final
Escreva `docs/briefs/2026-12-09-radar-mapa-backend-RELATORIO.md` com: arquivos alterados, o que cada comando faz, saída do `pnpm check` e dos testes, e o que ficou de fora ou duvidoso.
