import { FieldRecord } from '../types';

export const SUPABASE_URL = 'https://mzguwfuncsmgihzmeqoq.supabase.co/rest/v1/BaseLeitura?select=*';
export const SUPABASE_API_KEY = 'sb_publishable_7ikVHkk3N6N7uv2-cmSsTg_VMgP9IMO';

/**
 * Maps raw Supabase record to normalized FieldRecord conforming to SAL business logic.
 * Field names supported:
 * MÊS, ANO, INSTALACAO, MEDIDOR, REG, RAZAO, RZ_UL_LV, UL, FOTO, TIPO, MATR, NL,
 * DATA, HORA, ENDERECO, LEITURA, CONSUMO, nosb_impedimento, nosb_simulacao,
 * digitacao, cna, consistencia, CICLO.
 */
export function mapSupabaseRecordToFieldRecord(raw: any): FieldRecord {
  const mesRaw = raw['MÊS'] ?? raw['MES'] ?? raw['Mes'] ?? raw['mes'] ?? '';
  const mes = String(mesRaw).trim();

  const anoRaw = raw['ANO'] ?? raw['Ano'] ?? raw['ano'];
  const ano = anoRaw !== undefined && anoRaw !== null && String(anoRaw).trim() !== ''
    ? (Number(anoRaw) || 0)
    : 0;

  // Preserve exact installation string with dots and dashes
  const instalacao = String(raw['INSTALACAO'] ?? raw['instalacao'] ?? raw['Instalacao'] ?? '').trim();
  const medidor = String(raw['MEDIDOR'] ?? raw['medidor'] ?? raw['Medidor'] ?? '').trim();
  const regRaw = raw['REG'] ?? raw['reg'] ?? '';
  const reg = regRaw !== undefined && regRaw !== null ? String(regRaw).trim() : '';

  // Razão (maps to rz with 2-digit padding when numeric)
  const razaoRaw = raw['RAZAO'] ?? raw['razao'] ?? raw['rz'] ?? '';
  const rzTrimmed = String(razaoRaw).trim();
  const rz = rzTrimmed
    ? (/^\d+$/.test(rzTrimmed) ? rzTrimmed.padStart(2, '0') : rzTrimmed)
    : '';

  const ul = String(raw['UL'] ?? raw['ul'] ?? '').trim();
  const rzUlRaw = raw['RZ_UL_LV'] ?? raw['rz_ul_lv'] ?? '';
  const rzUlDigits = String(rzUlRaw).replace(/\D/g, '');
  const rz_ul_lv = rzUlDigits
    ? Number(rzUlDigits)
    : (rz && ul ? (Number(`${rz}${ul}`) || 0) : 0);

  const foto = String(raw['FOTO'] ?? raw['foto'] ?? '').trim().toUpperCase();
  const tipo = String(raw['TIPO'] ?? raw['tipo'] ?? '').trim().toUpperCase();
  const matr = String(raw['MATR'] ?? raw['matr'] ?? '').trim();
  const nl = String(raw['NL'] ?? raw['nl'] ?? '0').trim();

  const dataOriginal = String(raw['DATA'] ?? raw['data'] ?? raw['data_original'] ?? '').trim();
  const horaOriginal = String(raw['HORA'] ?? raw['hora'] ?? raw['hora_original'] ?? '').trim();
  const endereco = String(raw['ENDERECO'] ?? raw['endereco'] ?? '').trim();

  const leituraVal = raw['LEITURA'] ?? raw['leitura'] ?? raw['l_atual'] ?? 0;
  const l_atual = Number(leituraVal) || 0;

  const consumoVal = raw['CONSUMO'] ?? raw['consumo'] ?? 0;
  const consumo = Number(consumoVal) || 0;

  const nosb_impedimento = String(raw['nosb_impedimento'] ?? raw['NOSB_IMPEDIMENTO'] ?? '').trim();
  const nosb_simulacao = String(raw['nosb_simulacao'] ?? raw['NOSB_SIMULACAO'] ?? '').trim();

  const digitacaoRaw = raw['digitacao'] ?? raw['DIGITACAO'];
  const digitacao = digitacaoRaw !== undefined && digitacaoRaw !== null && String(digitacaoRaw).trim() !== ''
    ? (Number(digitacaoRaw) || 0)
    : 0;

  const cna = String(raw['cna'] ?? raw['CNA'] ?? '').trim();
  const consistencia = String(raw['consistencia'] ?? raw['CONSISTENCIA'] ?? '').trim();
  const rawCiclo = raw['CICLO'] ?? raw['ciclo'];
  const ciclo = rawCiclo !== undefined && rawCiclo !== null ? String(rawCiclo) : '';

  return {
    Mes: mes,
    Ano: ano,
    instalacao,
    medidor,
    reg,
    rz,
    rz_ul_lv,
    ul,
    foto,
    tipo,
    matr,
    nl,
    data_original: dataOriginal,
    hora_original: horaOriginal,
    endereco,
    l_atual,
    consumo,
    nosb_impedimento,
    nosb_simulacao,
    digitacao,
    cna,
    consistencia,
    ciclo,
  };
}

const DETERMINISTIC_ORDER =
  'INSTALACAO.asc,MEDIDOR.asc,REG.asc,ANO.asc,MÊS.asc,RAZAO.asc,DATA.asc,HORA.asc,NL.asc,LEITURA.asc,CONSUMO.asc';

const NOT_DIGIT_FILTERS = Array.from({ length: 10 }, (_, d) => `INSTALACAO.not.like.${d}*`).join(',');
const INSTALACAO_PARTITIONS: Array<{ name: string; filter: string }> = [
  ...Array.from({ length: 10 }, (_, d) => ({
    name: `digit_${d}`,
    filter: `INSTALACAO=like.${d}*`,
  })),
  {
    name: 'other_or_null',
    filter: `or=(INSTALACAO.is.null,and(${NOT_DIGIT_FILTERS}))`,
  },
];

async function fetchOrderedPageWithRetry(
  partitionFilter: string,
  offset: number,
  initialLimit: number,
  headers: Record<string, string>
): Promise<{ rows: any[]; usedLimit: number }> {
  let currentLimit = initialLimit;
  let attempts = 0;
  const maxAttempts = 5;

  while (true) {
    attempts += 1;
    const pageUrl = `${SUPABASE_URL}&${partitionFilter}&order=${encodeURIComponent(DETERMINISTIC_ORDER)}&limit=${currentLimit}&offset=${offset}`;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(pageUrl, { headers, signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        if (attempts < maxAttempts && (res.status >= 500 || res.status === 429)) {
          currentLimit = Math.max(500, Math.floor(currentLimit / 2));
          await new Promise((r) => setTimeout(r, 400 * attempts));
          continue;
        }
        const errText = await res.text().catch(() => '');
        throw new Error(`Erro ${res.status} ao consultar API do Supabase: ${errText || res.statusText}`);
      }

      const data = await res.json();
      return {
        rows: Array.isArray(data) ? data : [],
        usedLimit: currentLimit,
      };
    } catch (err: any) {
      if (attempts < maxAttempts) {
        currentLimit = Math.max(500, Math.floor(currentLimit / 2));
        await new Promise((r) => setTimeout(r, 400 * attempts));
        continue;
      }
      throw err;
    }
  }
}

/**
 * Fetches 100% of records from Supabase BaseLeitura API using disjoint,
 * collectively exhaustive INSTALACAO partitions and full deterministic ORDER BY
 * pagination with adaptive retry/halving so no row is skipped, duplicated, or truncated.
 */
export async function fetchSupabaseBaseLeitura(
  onProgress?: (loadedCount: number) => void,
  onBatchLoaded?: (newBatch: FieldRecord[], totalSoFar: number) => void
): Promise<FieldRecord[]> {
  const headers: Record<string, string> = {
    'apikey': SUPABASE_API_KEY,
    'Authorization': `Bearer ${SUPABASE_API_KEY}`,
    'Accept': 'application/json',
  };

  const PAGE_LIMIT = 5000;
  const PARTITION_CONCURRENCY = 2;
  const allMappedRecords: FieldRecord[] = [];
  let maxObservedBatch = 0;

  try {
    for (let i = 0; i < INSTALACAO_PARTITIONS.length; i += PARTITION_CONCURRENCY) {
      const partitionChunk = INSTALACAO_PARTITIONS.slice(i, i + PARTITION_CONCURRENCY);

      await Promise.all(
        partitionChunk.map(async (partition) => {
          let offset = 0;
          let limit = PAGE_LIMIT;

          while (true) {
            const { rows, usedLimit } = await fetchOrderedPageWithRetry(
              partition.filter,
              offset,
              limit,
              headers
            );

            if (rows.length > maxObservedBatch) {
              maxObservedBatch = rows.length;
            }

            if (rows.length === 0) {
              break;
            }

            const mappedBatch = rows.map(mapSupabaseRecordToFieldRecord);
            allMappedRecords.push(...mappedBatch);

            if (onBatchLoaded) {
              onBatchLoaded(mappedBatch, allMappedRecords.length);
            }
            if (onProgress) {
              onProgress(allMappedRecords.length);
            }

            offset += rows.length;
            limit = usedLimit;

            // Only stop immediately when strictly smaller than both the requested limit
            // AND unlikely to be a server-side max_rows cap (e.g., 1000/5000/10000).
            const mightBeServerCap =
              rows.length % 500 === 0 && maxObservedBatch <= rows.length && rows.length < usedLimit;

            if (rows.length < usedLimit && !mightBeServerCap) {
              break;
            }
          }
        })
      );
    }

    return allMappedRecords;
  } catch (err: any) {
    console.error('Erro na conexão com Supabase:', err);
    throw new Error(err.message || 'Falha ao buscar dados na API do Supabase.');
  }
}
