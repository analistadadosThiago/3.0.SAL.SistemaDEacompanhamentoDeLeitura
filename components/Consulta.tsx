import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { FieldRecord, MONTH_ORDER } from '../types';
import { 
  Search, RotateCcw, FileSpreadsheet, FileText, 
  TrendingUp, AlertCircle, Hash,
  ArrowUpWideNarrow, ArrowDownWideNarrow, Filter, Printer
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, Cell, LabelList
} from 'recharts';
import * as XLSX from 'xlsx';
import { exportPdfReport } from '../utils/pdfExport';

export function formatInstalacao(val: string | number | undefined | null): string {
  if (!val) return '';
  // Strictly preserve the exact raw value from the database with all dots and dashes intact
  return String(val).trim();
}

const UL_CIDADE_MAP: Record<string, string> = {
  '0437': 'Abre Campo',
  '0406': 'Acaiaca',
  '1820': 'Agua Limpa',
  '1532': 'Aguas Ferreas',
  '0309': 'Alvinopolis',
  '0407': 'Amparo Do Serra',
  '0413': 'Antonio Pereira',
  '0415': 'Barra Longa',
  '0449': 'Barro Branco',
  '1546': 'Barroso1',
  '0418': 'Cacheira Do Campo',
  '0416': 'Diogo De Vasconcelos',
  '0405': 'Dom Silverio',
  '1574': 'Granada',
  '0443': 'Guaraciaba',
  '0133': 'Itabirito',
  '0463': 'Jatiboca',
  '0432': 'Jequeri',
  '0419': 'Mariana',
  '0408': 'Oratorios',
  '0417': 'Ouro Preto',
  '1504': 'Pedra Bonita',
  '0409': 'Piedade De Ponte Nova',
  '0401': 'Ponte Nova',
  '0404': 'Porto Firme',
  '0436': 'Raul Soares',
  '0403': 'Rio Casca',
  '0410': 'Rio Doce',
  '0411': 'Santa Cruz Do Escalvado',
  '0435': 'Santa Margarida',
  '0438': 'Santo Antonio Do Grama',
  '0434': 'São Pedro Dos Ferros',
  '0475': 'Sem Peixe',
  '0429': 'Teixeiras',
  '0412': 'Urucania',
  '0493': 'Vermelho Novo',
  '0428': 'Vicosa',
  '1916': 'Vila Samarco',
  '1535': 'Vista Alegre',
  '1332': 'Belmiro Braga',
  '1310': 'Bias Fortes',
  '1333': 'Bicas',
  '1906': 'Cachoeirinha',
  '2064': 'Cagado',
  '1046': 'Caiapo',
  '1334': 'Chacara',
  '1335': 'Chiador',
  '1326': 'Coronel Pacheco',
  '0006': 'Coruja',
  '1012': 'Estrela Dalva',
  '1312': 'Ewbank Da Camara',
  '1325': 'Goiana',
  '1345': 'Guarara',
  '0717': 'J.Fora - Ag.Brumado',
  '0747': 'J.Fora - Ag.Castelinho',
  '0732': 'J.Fora - Ag.Sao Mateus',
  '1346': 'J.Fora - Benfica',
  '1315': 'Lima Duarte',
  '2056': 'Lot. Agua E Sol',
  '1336': 'Mar De Espanha',
  '1337': 'Maripa De Minas',
  '1338': 'Matias Barbosa',
  '1339': 'Olaria',
  '1340': 'Pedro Teixeira',
  '1341': 'Pequeri',
  '1327': 'Piau',
  '1785': 'Reg Faz Da Posse',
  '1784': 'Reg Faz S Paulo',
  '1782': 'Reg Faz S Quiteria',
  '1786': 'Reg Ponte Do Zamba',
  '1350': 'Rio Novo',
  '1028': 'Rio Preto',
  '9223': 'Santa Barbara Monte Verde',
  '1342': 'Santana Do Deserto',
  '1314': 'Santos Dumont',
  '1343': 'Senador Cortes',
  '2066': 'Sertao',
  '1344': 'Simao Pereira',
  '1783': 'Sobragy',
  '2065': 'Triqueda',
  '9123': 'Valadares',
  '1047': 'Valao Quente',
  '1040': 'Volta Grande',
  '1321': 'Alfredo Vasconcelos',
  '1302': 'Alto Rio Doce',
  '1303': 'Antonio Carlos',
  '1318': 'Aracitaba',
  '1301': 'Barbacena',
  '1122': 'Barroso',
  '1212': 'Belo Vale',
  '1317': 'Bras Pires',
  '1324': 'Capela Nova',
  '1207': 'Caranaiba',
  '1304': 'Carandai',
  '1406': 'Carrancas',
  '1208': 'Casa Grande',
  '1225': 'Catas Altas Da Noruega',
  '1313': 'Cipotanea',
  '1112': 'Conceicao Da Barra Minas',
  '1211': 'Congonhas',
  '1201': 'Conselheiro Lafaiete',
  '1114': 'Coronel Xavier Chaves',
  '1204': 'Cristiano Otoni',
  '1307': 'Desterro Do Melo',
  '1108': 'Dores De Campos',
  '1311': 'Dores Do Turvo',
  '1213': 'Entre Rios De Minas',
  '1305': 'Ibertioga',
  '1205': 'Itaverava',
  '1408': 'Itutinga',
  '1219': 'Jeceaba',
  '1103': 'Lagoa Dourada',
  '1221': 'Lamim',
  '1172': 'Madre De Deus De Minas',
  '1020': 'Merces',
  '0423': 'Miguel Burnier',
  '1215': 'Moeda',
  '1407': 'Nazareno',
  '1328': 'Oliveira Fortes',
  '1202': 'Ouro Branco',
  '1329': 'Paiva',
  '1721': 'Patraq. Ob',
  '1132': 'Piedade Do Rio Grande',
  '1203': 'Piranga',
  '0908': 'Pires',
  '1107': 'Prados',
  '1222': 'Presidente Bernardes',
  '1209': 'Queluzito',
  '1104': 'Resende Costa',
  '1308': 'Ressaquinha',
  '1223': 'Rio Espera',
  '1119': 'Ritapolis',
  '1309': 'Santa Barbara Do Tugurio',
  '1978': 'Santa Cruz De Minas',
  '1316': 'Santa Rita De Ibitipoca',
  '1177': 'Santana Do Garambeu',
  '1224': 'Santana Dos Montes',
  '1218': 'Sao Bras Do Suacui',
  '1101': 'Sao Joao Del Rei',
  '1105': 'Sao Tiago',
  '1220': 'Senhora De Oliveira',
  '1306': 'Senhora Dos Remedios',
  '1036': 'Tabuleiro',
  '1106': 'Tirandentes',
  '1414': 'V Oper Us Itutinga',
  '0656': 'Vitorinos',
};

function getCidadeRegiaoByUl(ul: string | number | undefined | null): string {
  const raw = String(ul ?? '').trim();
  if (!raw) return '—';
  const padded = /^\d+$/.test(raw) ? raw.padStart(4, '0') : raw;
  return UL_CIDADE_MAP[padded] || UL_CIDADE_MAP[raw] || '—';
}

function formatMesAnoNome(mes: string | undefined | null, ano: number | string | undefined | null): string {
  const mesRaw = String(mes || '').trim();
  const mesNome = mesRaw
    ? mesRaw.charAt(0).toUpperCase() + mesRaw.slice(1).toLowerCase()
    : '';
  const anoStr = ano !== undefined && ano !== null ? String(ano).trim() : '';
  return mesNome && anoStr ? `${mesNome}/${anoStr}` : (mesNome || anoStr || '—');
}

function formatAnoMes(ano: number, mes: string): string {
  const mNum = MONTH_ORDER[String(mes || '').trim().toUpperCase()];
  if (mNum) {
    return `${ano}/${String(mNum).padStart(2, '0')}`;
  }
  return `${ano}/${mes || ''}`;
}

function formatDateDot(raw: string | undefined | null): string {
  const s = String(raw || '').trim();
  if (!s) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    return s.replace(/\//g, '.');
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}.${m}.${y}`;
  }
  return s;
}

function parseDateMs(raw: string | undefined | null): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const brMatch = s.match(/^(\d{2})[\/.](\d{2})[\/.](\d{4})$/);
  if (brMatch) {
    const d = Number(brMatch[1]);
    const m = Number(brMatch[2]);
    const y = Number(brMatch[3]);
    return Date.UTC(y, m - 1, d);
  }
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }
  return null;
}

export const Consulta: React.FC = () => {
  const { records } = useData();

  const [instalacao, setInstalacao] = useState('');
  const [medidor, setMedidor] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<FieldRecord[]>([]);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number>(0);
  const [sortDesc, setSortDesc] = useState<boolean>(true);

  // Aceita exatamente o formato presente na base (números, pontos, traços)
  const handleInstalacaoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInstalacao(val);
    if (val) setMedidor('');
  };

  const handleMedidorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setMedidor(val);
    if (val) setInstalacao('');
  };

  const handlePesquisar = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const instClean = instalacao.trim().toLowerCase();
    const instDigits = instClean.replace(/\D/g, '');
    const medClean = medidor.trim().toLowerCase();

    if (!instClean && !medClean) return;

    const matched = records.filter((r) => {
      if (instClean) {
        const rInst = String(r.instalacao || '').trim().toLowerCase();
        const rDigits = rInst.replace(/\D/g, '');

        // 1. Correspondência exata da string ou dos dígitos
        const matchExact = rInst === instClean || (instDigits !== '' && rDigits === instDigits);
        // 2. Substring direta no valor cadastrado
        const matchSubstring = rInst.includes(instClean);
        // 3. Substring pelos dígitos se houver pelo menos 2 dígitos
        const matchDigits = instDigits.length >= 2 && rDigits.includes(instDigits);
        // 4. Substring ignorando caracteres especiais (pontos, traços, barras)
        const rAlphaNum = rInst.replace(/[^a-z0-9]/g, '');
        const instAlphaNum = instClean.replace(/[^a-z0-9]/g, '');
        const matchAlphaNum = instAlphaNum.length >= 2 && rAlphaNum.includes(instAlphaNum);

        if (matchExact || matchSubstring || matchDigits || matchAlphaNum) {
          return true;
        }
      }
      if (medClean) {
        const rMed = String(r.medidor || '').toLowerCase().trim();
        if (rMed.includes(medClean)) return true;
      }
      return false;
    });

    // Ordenar por Mês (ordem cronológica de calendário: Janeiro, Fevereiro...) e Ano crescente
    matched.sort((a, b) => {
      const anoA = Number(a.Ano) || 0;
      const anoB = Number(b.Ano) || 0;
      if (anoA !== anoB) return anoA - anoB;

      const mesOrderA = MONTH_ORDER[String(a.Mes || '').toUpperCase()] || 99;
      const mesOrderB = MONTH_ORDER[String(b.Mes || '').toUpperCase()] || 99;
      return mesOrderA - mesOrderB;
    });

    setSearchResults(matched);
    setSelectedRowIndex(0);
    setHasSearched(true);
  };

  // Botão "Fazer nova pesquisa": limpa o campo de busca e a tela atual
  const handleNovaPesquisa = () => {
    setInstalacao('');
    setMedidor('');
    setHasSearched(false);
    setSearchResults([]);
    setSelectedRowIndex(0);
  };

  // Histórico de COD: Código e Ocorrência
  const resumoCod = useMemo(() => {
    const counts: Record<string, number> = {};
    searchResults.forEach((r) => {
      const cod = String(r.nl || '0').trim();
      counts[cod] = (counts[cod] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([codigo, ocorrencia]) => ({ codigo, ocorrencia }))
      .sort((a, b) => b.ocorrencia - a.ocorrencia);
  }, [searchResults]);

  // Progressão de consumo em formato de dados e gráfico
  const consumoProgression = useMemo(() => {
    return searchResults.map((r) => ({
      periodo: `${r.Mes.slice(0, 3)}/${String(r.Ano).slice(-2)}`,
      periodoCompleto: `${r.Mes}/${r.Ano}`,
      leitura: Number(r.l_atual) || 0,
      consumo: Number(r.consumo) || 0,
      nl: r.nl || '0',
      impedimento: r.nosb_impedimento || (String(r.nl) === '0' ? 'LEITURA REGULAR' : 'IMPEDIMENTO'),
    }));
  }, [searchResults]);

  // Dados enriquecidos para a tabela SAP (ordem configurável, cálculo real de NºDias e kwh Médio)
  const tableRows = useMemo(() => {
    if (searchResults.length === 0) return [];

    // Calcular NºDias e média móvel em ordem cronológica crescente usando apenas dados reais da base
    const prevDateByKey = new Map<string, number>();
    const totalConsumoGeral = searchResults.reduce((acc, r) => acc + (Number(r.consumo) || 0), 0);
    const mediaGeral = searchResults.length > 0 ? Math.round(totalConsumoGeral / searchResults.length) : 0;

    const enriched = searchResults.map((r, origIdx) => {
      const regKey = `${r.instalacao}_${r.medidor}_${r.reg}`;
      const currMs = parseDateMs(r.data_original);
      const prevMs = prevDateByKey.get(regKey) ?? null;
      let numDias: number | null = null;
      if (currMs !== null && prevMs !== null && currMs > prevMs) {
        numDias = Math.round((currMs - prevMs) / 86400000);
      }
      if (currMs !== null) {
        prevDateByKey.set(regKey, currMs);
      }

      const kwhFat = Number(r.consumo) || 0;
      const kwhMedia = mediaGeral;

      return {
        record: r,
        origIdx,
        anoMes: formatAnoMes(r.Ano, r.Mes),
        dtLeit: formatDateDot(r.data_original),
        numDias,
        kwhFat,
        kwhMedia,
      };
    });

    return sortDesc ? [...enriched].reverse() : enriched;
  }, [searchResults, sortDesc]);

  // Média geral de consumo com base na coluna CONSUMO dos registros consultados
  const mediaConsumo = useMemo(() => {
    if (searchResults.length === 0) return 0;
    const total = searchResults.reduce((acc, r) => acc + (Number(r.consumo) || 0), 0);
    return Math.round(total / searchResults.length);
  }, [searchResults]);

  const activeHeaderRecord = tableRows[selectedRowIndex]?.record || tableRows[0]?.record || searchResults[0];

  // Exportar Excel
  const exportToExcel = () => {
    if (searchResults.length === 0) return;
    const now = new Date();
    const dataHoraStr = now.toLocaleString('pt-BR');

    const titleRows = [
      ['Sistema de Análise de Leitura'],
      ['Relatório: Consulta de Instalação e Medidor'],
      [`Data e Hora do Relatório: ${dataHoraStr}`],
      [`Filtro Pesquisado: ${instalacao ? `Instalação ${instalacao}` : `Medidor ${medidor}`}`],
      [],
    ];

    const headers = [
      'MES', 'ANO', 'UL', 'INSTALAÇÃO', 'MEDIDOR', 'REG', 'MATR',
      'NL', 'LEITURA', 'CONSUMO', 'DIG', 'FOTO', 'NOSB.IMP', 'NOSB.SIM'
    ];

    const dataRows = searchResults.map((r) => [
      r.Mes,
      r.Ano,
      r.rz_ul_lv,
      formatInstalacao(r.instalacao),
      r.medidor,
      r.reg,
      r.matr,
      r.nl,
      r.l_atual,
      r.consumo,
      r.digitacao,
      r.foto,
      r.nosb_impedimento,
      r.nosb_simulacao
    ]);

    const aoa = [...titleRows, headers, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Consulta');
    XLSX.writeFile(wb, `SAL_Consulta_${(instalacao || medidor).replace(/[.\-]/g, '_')}_${now.toISOString().slice(0, 10)}.xlsx`);
  };

  // Exportar PDF via jsPDF & autoTable
  const exportToPDF = () => {
    if (searchResults.length === 0) return;

    exportPdfReport({
      title: 'Consulta Técnica de Instalação e Medidor',
      subtitle: `Registro Selecionado: ${instalacao ? `Instalação ${instalacao}` : `Medidor ${medidor}`}`,
      filters: `Total de registros cronológicos encontrados: ${searchResults.length}`,
      filename: `SAL_Consulta_${(instalacao || medidor).replace(/[.\-]/g, '_')}`,
      orientation: 'landscape',
      tables: [
        {
          title: 'Histórico Completo de Medições e Ocorrências',
          headers: [
            'MES', 'ANO', 'UL', 'INSTALAÇÃO', 'MEDIDOR', 'REG', 'MATR',
            'NL', 'LEITURA', 'CONSUMO', 'DIG', 'FOTO', 'NOSB.IMP', 'NOSB.SIM'
          ],
          data: searchResults.map((r) => [
            r.Mes,
            r.Ano,
            r.rz_ul_lv,
            formatInstalacao(r.instalacao),
            r.medidor,
            r.reg,
            r.matr,
            r.nl,
            r.l_atual,
            r.consumo,
            r.digitacao,
            r.foto,
            r.nosb_impedimento || '—',
            r.nosb_simulacao || '—',
          ]),
        },
        {
          title: 'Resumo Histórico de COD (Códigos de Não-Leitura)',
          headers: ['CÓDIGO (NL)', 'TOTAL DE OCORRÊNCIAS'],
          data: resumoCod.map(c => [c.codigo, c.ocorrencia]),
        },
      ],
    });
  };

  const nowPrintStr = new Date().toLocaleString('pt-BR');

  return (
    <div className="space-y-8 animate-fade-in text-slate-100 print:p-0 pb-12">
      {/* CABEÇALHO PARA IMPRESSÃO (PDF) COM NOME DO SISTEMA E DATA/HORA */}
      <div className="hidden print:block mb-4 pb-2 border-b border-slate-300 text-slate-900">
        <h1 className="text-xl font-bold uppercase tracking-tight">Sistema de Análise de Leitura</h1>
        <p className="text-xs text-slate-600">
          Relatório de Consulta de Instalação / Medidor • Emitido em: <strong>{nowPrintStr}</strong>
        </p>
      </div>

      {/* TÍTULO DO MENU NO TOPO */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600/20 text-cyan-400 border border-blue-500/30">
            <Search className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              2. Consulta de instalação/medidor
            </h1>
            <p className="text-xs text-slate-400">
              Histórico de leitura/Codificação
            </p>
          </div>
        </div>
      </div>

      {/* ÁREA DE FILTROS E PESQUISA */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl print:hidden">
        <form onSubmit={handlePesquisar} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          {/* Campo Instalação: aceita exatamente o formato presente na base */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
              Instalação
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Ex: 994.108.018-03 ou 99410801803"
                value={instalacao}
                onChange={handleInstalacaoChange}
                className="w-full px-4 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-blue-500 transition-colors"
              />
              {instalacao && (
                <button
                  type="button"
                  onClick={() => setInstalacao('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-500">Busca ampla por qualquer caractere ou formato</p>
          </div>

          {/* Campo Medidor */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
              Por Medidor
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Ex: 14238712"
                value={medidor}
                onChange={handleMedidorChange}
                className="w-full px-4 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-white font-mono focus:outline-none focus:border-blue-500 transition-colors"
              />
              {medidor && (
                <button
                  type="button"
                  onClick={() => setMedidor('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-500">Identificação alfanumérica do medidor</p>
          </div>

          {/* Botões de Ação */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleNovaPesquisa}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
              title="Limpar campos e tela"
            >
              <RotateCcw className="w-4 h-4" />
              Nova Pesquisa
            </button>
            <button
              type="submit"
              className="flex-1 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-blue-600/25 active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              Pesquisar
            </button>
          </div>
        </form>
      </div>

      {/* RESULTADOS DA CONSULTA */}
      {hasSearched && searchResults.length > 0 && (
        <div className="space-y-8 animate-fade-in">
          {/* TABELA PRINCIPAL: LAYOUT MODELO SAP */}
          <div className="bg-[#EAEEF5] border border-[#9FB0C3] rounded-md shadow-xl overflow-hidden text-[#1E293B] print:border print:border-slate-400 print:bg-white print:text-black">
            {/* PARTE SUPERIOR: CABEÇALHO DE INFORMAÇÕES */}
            {activeHeaderRecord && (
              <div className="px-4 py-3 bg-[#EAEEF5] border-b border-[#B7C4D4] text-[12px] space-y-2">
                {/* Linha 1: Instalação */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-32 shrink-0 font-normal text-[#1E293B]">Instalação</span>
                    <span className="min-w-[148px] px-2 py-0.5 bg-[#DCE3EC] border-2 border-[#DC2626] font-mono font-semibold text-[#0F172A] leading-tight">
                      {formatInstalacao(activeHeaderRecord.instalacao) || '—'}
                    </span>
                  </div>
                </div>

                {/* Linha 2: Local da instalação + Cidade/Regiao */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-36 shrink-0 font-normal text-[#1E293B]">Local da instalação</span>
                    <span className="min-w-[148px] px-2 py-0.5 bg-[#F4F7FA] border border-[#AEB9C7] font-mono text-[#0B5CAD] underline leading-tight">
                      {activeHeaderRecord.ul || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[#1E293B]">Cidade/Regiao:</span>
                    <span className="px-2 py-0.5 bg-[#DCE3EC] border border-[#B0BCCB] text-[#1E293B] font-medium leading-tight">
                      {getCidadeRegiaoByUl(activeHeaderRecord.ul)}
                    </span>
                  </div>
                </div>

                {/* Linha 3: ENDEREÇO */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="w-36 shrink-0 font-semibold text-[#1E293B] uppercase">ENDEREÇO:</span>
                  <span className="text-[#1E293B] min-w-0 flex-1" title={activeHeaderRecord.endereco}>
                    {activeHeaderRecord.endereco || '—'}
                  </span>
                </div>

                {/* Linha 4: Media de consumo */}
                <div className="flex flex-wrap items-center gap-x-8 gap-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <span className="w-36 shrink-0 font-normal text-[#1E293B]">Media de consumo:</span>
                    <span className="min-w-[130px] px-2 py-0.5 bg-[#DCE3EC] border border-[#B0BCCB] font-mono text-[#1E293B] leading-tight">
                      {mediaConsumo.toLocaleString('pt-BR')}
                    </span>
                  </div>
                </div>

                {/* Linha 5: Unidade de Leitura + Classe (somente texto após o número) */}
                <div className="flex flex-wrap items-center gap-x-8 gap-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-36 shrink-0 font-normal text-[#1E293B]">Unidade de Leitura:</span>
                    <span className="min-w-[100px] px-2 py-0.5 bg-[#DCE3EC] border border-[#B0BCCB] font-mono text-[#1E293B] leading-tight">
                      {activeHeaderRecord.rz_ul_lv || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-normal text-[#1E293B]">Classe:</span>
                    <span className="min-w-[110px] px-2 py-0.5 bg-[#DCE3EC] border border-[#B0BCCB] text-[#1E293B] font-medium leading-tight">
                      {String(activeHeaderRecord.tipo || '').replace(/^\s*\d+\s*[-–]?\s*/, '').trim() || '—'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* BARRA DE FERRAMENTAS LOGO ABAIXO DO CABEÇALHO */}
            <div className="px-2.5 py-1.5 bg-[#E2E9F2] border-b border-[#B7C4D4] flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSortDesc(true)}
                  title="Ordenar mais recente primeiro"
                  className={`p-1 border rounded-sm cursor-pointer ${
                    sortDesc
                      ? 'bg-[#CCE0F5] border-[#6B93C4] text-[#0F294A]'
                      : 'bg-[#F1F5F9] hover:bg-[#DCE7F5] border-[#9FB0C3] text-[#1E3A5F]'
                  }`}
                >
                  <ArrowDownWideNarrow className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortDesc(false)}
                  title="Ordenar mais antigo primeiro"
                  className={`p-1 border rounded-sm cursor-pointer ${
                    !sortDesc
                      ? 'bg-[#CCE0F5] border-[#6B93C4] text-[#0F294A]'
                      : 'bg-[#F1F5F9] hover:bg-[#DCE7F5] border-[#9FB0C3] text-[#1E3A5F]'
                  }`}
                >
                  <ArrowUpWideNarrow className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSortDesc((prev) => !prev)}
                  title="Alternar ordenação"
                  className="p-1 bg-[#F1F5F9] hover:bg-[#DCE7F5] border border-[#9FB0C3] rounded-sm text-[#1E3A5F] cursor-pointer"
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>
                <span className="h-4 w-px bg-[#B0BCCB] mx-0.5" />
                <button
                  type="button"
                  onClick={exportToPDF}
                  title="Imprimir / Exportar PDF"
                  className="p-1 bg-[#F1F5F9] hover:bg-[#DCE7F5] border border-[#9FB0C3] rounded-sm text-[#1E3A5F] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={exportToExcel}
                  title="Exportar para Excel"
                  className="p-1 bg-[#F1F5F9] hover:bg-[#DCE7F5] border border-[#9FB0C3] rounded-sm text-[#15803D] cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#334155] font-semibold">
                <span>{tableRows.length} leituras encontradas</span>
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="flex items-center gap-1 px-2 py-0.5 bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] hover:bg-[#BBF7D0] rounded-sm text-[11px] font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={exportToPDF}
                  className="flex items-center gap-1 px-2 py-0.5 bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FECACA] rounded-sm text-[11px] font-semibold cursor-pointer"
                >
                  <FileText className="w-3 h-3" />
                  PDF
                </button>
              </div>
            </div>

            {/* TABELA DE DADOS NO PADRÃO PLANILHA DA IMAGEM */}
            <div className="overflow-x-auto custom-scrollbar bg-white">
              <table className="w-full text-left text-[12px] font-sans border-collapse border border-[#9FB0C3] text-[#1E293B]">
                <thead className="bg-[#DCE4EE] text-[#1E293B]">
                  <tr>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">MÊS/ANO</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">MEDIDOR</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-center">REG</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">MATR</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-center">NL</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-right">LEITURA</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-right">CONSUMO</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-center">DIG</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-center">IMPRESSAO</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-center">FOTO</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">NOSB.IMP</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">NOSB.SIM</th>
                    <th className="py-2 px-2.5 whitespace-nowrap border border-[#9FB0C3] font-semibold text-left">CONSISTENCIA</th>
                  </tr>
                </thead>
                <tbody className="font-sans text-[12px] font-normal tabular-nums text-[#1E293B]">
                  {tableRows.map(({ record: row }, idx) => {
                    const isSelected = idx === selectedRowIndex;
                    return (
                      <tr
                        key={idx}
                        onClick={() => setSelectedRowIndex(idx)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#B7D5F0] hover:bg-[#A8CBEB]'
                            : 'odd:bg-white even:bg-[#F2F6FA] hover:bg-[#DCEBFA]'
                        }`}
                      >
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left">
                          {formatMesAnoNome(row.Mes, row.Ano)}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left">
                          {row.medidor || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-center">
                          {row.reg || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left">
                          {row.matr || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-center">
                          {row.nl || '0'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-right">
                          {Number(row.l_atual).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-right">
                          {Number(row.consumo).toLocaleString('pt-BR')}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-center">
                          {row.digitacao}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-center">
                          {row.cna || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-center">
                          {row.foto || '—'}
                        </td>
                        <td
                          className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left"
                          title={row.nosb_impedimento}
                        >
                          {row.nosb_impedimento || '—'}
                        </td>
                        <td
                          className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left"
                          title={row.nosb_simulacao}
                        >
                          {row.nosb_simulacao || '—'}
                        </td>
                        <td
                          className="py-1.5 px-2.5 border border-[#B7C4D4] whitespace-nowrap font-sans font-normal text-[#1E293B] text-left"
                          title={row.consistencia}
                        >
                          {row.consistencia || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* HISTÓRICO DE COD & GRÁFICO DE PROGRESSÃO DE CONSUMO */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Histórico quantitativo de COD */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
                <Hash className="w-4 h-4 text-cyan-400" />
                Histórico de COD
              </h3>
              <div className="flex-1 overflow-y-auto max-h-[300px] custom-scrollbar">
                <table className="w-full text-left text-xs border-collapse font-mono">
                  <thead className="bg-[#0b0f19] text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-2 px-3">CÓDIGO (NL)</th>
                      <th className="py-2 px-3 text-right">OCORRÊNCIA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {resumoCod.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/30">
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              item.codigo === '0'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-red-500/20 text-red-400'
                            }`}
                          >
                            {item.codigo}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-white font-bold">
                          {item.ocorrencia}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* GRÁFICO DE PROGRESSÃO DE CONSUMO (SOMENTE GRÁFICO) */}
            <div className="lg:col-span-2 bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-cyan-400" />
                  Progressão de Consumo
                </h3>
                <span className="text-[11px] text-slate-400 font-mono">
                  Consumo Histórico em kWh
                </span>
              </div>

              {/* GRÁFICO VERTICAL DE CONSUMO */}
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={consumoProgression} margin={{ top: 20, right: 20, left: 0, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                    <XAxis 
                      dataKey="periodo" 
                      stroke="#6b7280" 
                      tick={{ fill: '#9ca3af', fontSize: 10, fontWeight: '600' }}
                      dy={5}
                    />
                    <YAxis 
                      stroke="#6b7280" 
                      tick={{ fill: '#9ca3af', fontSize: 10 }}
                    />
                    <RechartsTooltip 
                      cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-[#0b0f19] border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-1">
                              <div className="font-bold text-white">{data.periodoCompleto}</div>
                              <div className="text-cyan-400 font-bold font-mono">
                                Consumo: {data.consumo.toLocaleString('pt-BR')} kWh
                              </div>
                              <div className="text-slate-300 font-mono text-[11px]">
                                Leitura Medida: {data.leitura.toLocaleString('pt-BR')}
                              </div>
                              <div className="text-slate-400 text-[10px]">
                                Código NL: {data.nl} ({data.impedimento})
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="consumo" fill="#0284c7" radius={[6, 6, 0, 0]} barSize={28}>
                      {consumoProgression.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={entry.nl !== '0' ? '#ef4444' : '#0284c7'} 
                        />
                      ))}
                      <LabelList 
                        dataKey="consumo" 
                        position="top" 
                        style={{ fill: '#9ca3af', fontSize: 9, fontWeight: 'bold' }} 
                        offset={5}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {hasSearched && searchResults.length === 0 && (
        <div className="bg-[#111827] border border-dashed border-slate-800 rounded-2xl p-12 text-center text-slate-400 space-y-2">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto opacity-70" />
          <h4 className="text-sm font-bold text-white">Nenhum Registro Encontrado</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Não foram encontrados registros correspondentes à instalação "{instalacao}" ou medidor "{medidor}".
          </p>
        </div>
      )}
    </div>
  );
};

export default Consulta;