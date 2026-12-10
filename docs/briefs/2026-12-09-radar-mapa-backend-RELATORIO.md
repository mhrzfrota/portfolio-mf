# Radar no mapa | Relatório do backend

**2026-12-09.** O Radar aceita coordenadas opcionais por lead, além dos serviços de tráfego pago e sistema de agendamento. O `radar:maps` entrega as coordenadas dos candidatos na saída JSON. O `radar:geo` consulta os leads sem localização e, por padrão, mostra uma prévia. A entrega está no disco para revisão do Claude. Zero commits e zero gravações no Supabase nesta execução.

## Comandos

| Comando | Efeito |
| --- | --- |
| `pnpm radar:maps -- "odontologia em Fortaleza CE" --cidade "Fortaleza, CE" --json` | Busca pelo kit com a exportação completa (`--full`), aplica os filtros habituais e inclui `lat` e `lng` quando há um par numérico. |
| `pnpm radar:maps -- --csv arquivo.csv --json` | Reaproveita o CSV indicado. Um arquivo antigo sem as colunas continua gerando candidatos, com as coordenadas ausentes. |
| `pnpm radar:geo` | Mostra ID, nome, coordenadas, fonte, confiança e endereço de até 30 leads sem local. Leads sem resultado também aparecem. |
| `pnpm radar:geo -- --so <id> --limite <n>` | Restringe a busca ao ID ou à quantidade informada. As duas opções também funcionam isoladamente. |
| `pnpm radar:geo -- --gravar` | Salva apenas os locais com confiança alta ou média e informa a quantidade gravada. |
| `pnpm radar:geo -- --gravar --aceitar-baixa` | Inclui os resultados de baixa confiança do Nominatim. |
| `pnpm radar:geo -- --manual <id> <lat> <lng> [--endereco "..."] [--bairro "..."]` | Valida os argumentos e define ou substitui o local do lead com fonte manual. O próprio modo manual grava. |
| `pnpm radar:geo -- --ajuda` | Exibe o uso, incluindo a seleção de kit por pasta e de dono por e-mail ou UUID. |

## Correspondência e gravação

A busca no Maps usa nome, cidade e UF na profundidade 1. Vale a primeira ficha compatível com coordenadas dentro dos limites do contrato. A confiança é `alta` quando os oito últimos dígitos coincidem com o telefone ou WhatsApp do lead. Para confiança `media`, a interseção deve cobrir pelo menos 60% do maior dos dois conjuntos de palavras distintas, após normalização de acentos e remoção de palavras vazias e sufixos como “Ltda.”.

Sem ficha compatível ou com o kit indisponível, o comando consulta o Nominatim com o identificador `mf-radar/1.0` e intervalo mínimo de um segundo entre pedidos da rodada. A cidade precisa coincidir com o município do endereço estruturado. Quando o resultado traz a sigla de estado, ela também precisa coincidir. A confiança é `baixa`. Endereços automáticos ficam limitados a 200 caracteres. O modo manual aponta erro para texto acima do limite.

A gravação passa por `comTrava`. O armazém relê o lead do dono selecionado e altera somente `dados.local` no conteúdo salvo. Confere os dados usados na busca e o local anterior. Usa a versão da linha do PostgreSQL (`xmin`) para detectar uma edição entre essa leitura e a atualização. Assim, preserva a pontuação, os critérios e edições de outros campos.

## Arquivos alterados ou criados

| Arquivo | Mudança |
| --- | --- |
| `shared/radar/tipos.ts` | Adiciona `LocalLead`, `Lead.local` e os dois serviços. |
| `shared/radar/criterios.ts` | Acrescenta os rótulos dos serviços. |
| `shared/radar/validar.ts` | Valida o objeto opcional, os limites geográficos, os textos e a fonte. |
| `scripts/radar/maps.ts` | Compartilha a busca e a leitura do CSV, pede a exportação completa e lê latitude e longitude. |
| `scripts/radar/geo.ts` | Implementa prévia, correspondência, consulta ao Nominatim, filtros e modos de gravação. |
| `scripts/radar/armazem.ts` | Adiciona a atualização condicional do local, sem recalcular a nota. |
| `package.json` | Registra o comando `radar:geo`. |
| `api/radar/busca.js` | Bundle regenerado com o esbuild do projeto. O teste de paridade exige que a API versionada incorpore o contrato compartilhado. |
| `scripts/radar/dados.test.ts` | Exercita limites, tipos, fonte, compatibilidade com leads antigos e aceitação dos serviços. |
| `scripts/radar/maps.test.ts`, `scripts/radar/fixtures/maps-coordenadas.csv` | Exercitam CSV completo, antigo e pares incompletos ou inválidos. |
| `scripts/radar/geo.test.ts` | Cobre telefone, nome, ordem dos resultados, cidade, filtros e prévia sem gravação, com fontes simuladas. |
| `scripts/radar/armazem.test.ts` | Confere a preservação dos demais campos, o isolamento por dono e o conflito de edição em memória. |
| `docs/briefs/2026-12-09-radar-mapa-backend-RELATORIO.md` | Registra a entrega e as verificações. |

## Verificação

Saída do `pnpm check`, código de saída 0.

```text
> matheus-frota-portfolio@1.0.0 check /Users/matheusfrota/projects/portfolio-mf-codex-radar
> tsc --noEmit
```

Trecho final de `pnpm test -- scripts/radar shared/radar`, código de saída 0.

```text
> vitest run --root . -- scripts/radar shared/radar

 Test Files  51 passed (51)
      Tests  542 passed (542)
   Start at  18:42:37
   Duration  3.87s
```

Com o separador duplo, esta versão do Vitest executou a suíte inteira. A execução complementar com o filtro direto, `pnpm exec vitest run --root . scripts/radar shared/radar`, também terminou com código 0.

```text
 Test Files  10 passed (10)
      Tests  73 passed (73)
```

A ajuda abriu pelo comando do pacote. Um kit simulado confirmou a chamada com `--full` e a leitura de um CSV em caminho com espaços. O PostgreSQL em memória (PGlite) aceitou a primeira atualização por `xmin` e recusou a tentativa com a versão antiga.

## Limites da verificação

Os testes usaram dados fictícios. A disponibilidade dos provedores na máquina de produção, a precisão para leads reais e a atualização por PostgREST no Supabase de produção ficaram sem verificação ao vivo. A sessão não executou os modos de gravação da CLI. O painel, as migrações e a régua de pontuação ficaram fora desta entrega.
