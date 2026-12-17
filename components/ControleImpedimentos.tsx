import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { MONTH_ORDER } from '../types';
import {
  Ban, PlayCircle, RotateCcw, FileSpreadsheet, FileText,
  ChevronLeft, ChevronRight, CheckCircle2, Percent, BarChart3,
  ListFilter, Layers
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, Cell, LabelList
} from 'recharts';
import ExcelJS from 'exceljs';
import { exportPdfReport } from '../utils/pdfExport';

const PAGE_SIZE = 20;

// Lista exata de códigos NL considerados impedimento de leitura neste controle
const IMPEDIMENTO_NL_CODES = new Set<string>([
  '3201', '3205', '3245', '3301', '3312', '3313', '3369', '3374', '3379',
  '3511', '3801', '3830', '3865', '3868', '3871', '3878', '3894',
  '3901', '3902', '3903', '3904', '3905', '3906', '3907', '3908',
  '5101', '5102', '5103', '5104', '5105', '5106', '5107', '5108', '5109',
  '5127', '5260', '5558', '5800', '5802',
  '6801', '6824', '6836', '6862', '6872'
]);

const formatMesNome = (rawMes: string): string => {
  const m = String(rawMes || '').trim();
  if (!m) return '';
  return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
};

const formatAnoMesNome = (mes: string, ano: number): string => {
  const mesNome = formatMesNome(mes);
  const anoStr = ano ? String(ano).trim() : '';
  return mesNome && anoStr ? `${mesNome}/${anoStr}` : (mesNome || anoStr || '—');
};

const formatRazaoSemPrefixo = (rz: string | number): string => {
  const raw = String(rz ?? '').trim();
  if (!raw) return '—';
  return /^\d+$/.test(raw) ? String(Number(raw)) : raw;
};

export const ControleImpedimentos: React.FC = () => {
  const { records, opcoesAnos, opcoesMeses, opcoesRazoes, opcoesMatriculas } = useData();

  // Filtros do menu
  const [filtroAno, setFiltroAno] = useState<string>('');
  const [filtroMes, setFiltroMes] = useState<string>('');
  const [filtroRz, setFiltroRz] = useState<string>('');
  const [filtroUl, setFiltroUl] = useState<string>('');
  const [filtroMatr, setFiltroMatr] = useState<string>('');
  const [filtroNl, setFiltroNl] = useState<string>('');

  // Filtros adicionais acima da tabela
  const [filtroTabelaNl, setFiltroTabelaNl] = useState<string>('');
  const [filtroTabelaPeriodo, setFiltroTabelaPeriodo] = useState<string>('');

  const [hasGenerated, setHasGenerated] = useState<boolean>(false);
  const [chartTab, setChartTab] = useState<'geral' | 'nota' | 'tipo' | 'tempo'>('geral');
  const [page, setPage] = useState<number>(1);

  // Opções dinâmicas de UL (coluna UL da base BaseLeitura)
  const opcoesUls = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (filtroAno && String(r.Ano) !== filtroAno) return;
      if (filtroMes && String(r.Mes).trim().toUpperCase() !== filtroMes.trim().toUpperCase()) return;
      if (filtroRz && String(r.rz).padStart(2, '0') !== filtroRz.padStart(2, '0')) return;
      const ulVal = r.ul !== undefined && r.ul !== null ? String(r.ul).trim() : '';
      if (ulVal !== '') {
        set.add(ulVal);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [records, filtroAno, filtroMes, filtroRz]);

  // Opções de Nota de Leiturista (coluna NL dentro da regra de impedimentos)
  const opcoesNl = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const nl = String(r.nl || '').trim();
      if (!IMPEDIMENTO_NL_CODES.has(nl)) return;
      if (filtroAno && String(r.Ano) !== filtroAno) return;
      if (filtroMes && String(r.Mes).trim().toUpperCase() !== filtroMes.trim().toUpperCase()) return;
      if (filtroRz && String(r.rz).padStart(2, '0') !== filtroRz.padStart(2, '0')) return;
      const ulVal = r.ul !== undefined && r.ul !== null ? String(r.ul).trim() : '';
      if (filtroUl && ulVal !== filtroUl.trim()) return;
      if (filtroMatr && String(r.matr || '').trim() !== filtroMatr.trim()) return;
      set.add(nl);
    });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [records, filtroAno, filtroMes, filtroRz, filtroUl, filtroMatr]);

  const handleGerar = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPage(1);
    setHasGenerated(true);
  };

  const handleNovaPesquisa = () => {
    setFiltroAno('');
    setFiltroMes('');
    setFiltroRz('');
    setFiltroUl('');
    setFiltroMatr('');
    setFiltroNl('');
    setFiltroTabelaNl('');
    setFiltroTabelaPeriodo('');
    setHasGenerated(false);
    setPage(1);
  };

  // Índice global por INSTALACAO dos meses/anos com impedimento para cálculo de meses consecutivos
  const instImpedimentoMonthsMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    records.forEach((r) => {
      const nl = String(r.nl || '').trim();
      if (!IMPEDIMENTO_NL_CODES.has(nl)) return;
      const inst = String(r.instalacao || '').trim();
      const ano = Number(r.Ano) || 0;
      const mesNum = MONTH_ORDER[String(r.Mes || '').trim().toUpperCase()] || 0;
      if (!inst || ano <= 0 || mesNum <= 0) return;

      const monthIdx = ano * 12 + (mesNum - 1);
      if (!map.has(inst)) {
        map.set(inst, new Set<number>());
      }
      map.get(inst)!.add(monthIdx);
    });
    return map;
  }, [records]);

  // Base do escopo (Ano, Mês, Razão, UL, Matrícula) para contagem de Leituras Realizadas (INSTALACAO)
  const baseScopeRecords = useMemo(() => {
    if (!hasGenerated) return [];
    return records.filter((r) => {
      if (filtroAno && String(r.Ano) !== filtroAno) return false;
      if (filtroMes && String(r.Mes).trim().toUpperCase() !== filtroMes.trim().toUpperCase()) return false;
      if (filtroRz && String(r.rz).padStart(2, '0') !== filtroRz.padStart(2, '0')) return false;
      const ulVal = r.ul !== undefined && r.ul !== null ? String(r.ul).trim() : '';
      if (filtroUl && ulVal !== filtroUl.trim()) return false;
      if (filtroMatr && String(r.matr || '').trim() !== filtroMatr.trim()) return false;
      return true;
    });
  }, [records, hasGenerated, filtroAno, filtroMes, filtroRz, filtroUl, filtroMatr]);

  // Registros filtrados pela regra de impedimentos (lista NL) + filtro Nota de Leiturista
  const impedimentRecords = useMemo(() => {
    if (!hasGenerated) return [];
    return baseScopeRecords.filter((r) => {
      const nl = String(r.nl || '').trim();
      if (!IMPEDIMENTO_NL_CODES.has(nl)) return false;
      if (filtroNl && nl !== filtroNl.trim()) return false;
      return true;
    });
  }, [baseScopeRecords, hasGenerated, filtroNl]);

  // 3 Cards (reaproveitando o mesmo cálculo de indicador usado nos controles do sistema)
  const cardsMetrics = useMemo(() => {
    const leiturasRealizadas = baseScopeRecords.filter(
      (r) => String(r.instalacao || '').trim() !== ''
    ).length;

    const codificacaoAplicada = impedimentRecords.filter(
      (r) => String(r.nl || '').trim() !== ''
    ).length;

    const indicador = leiturasRealizadas > 0
      ? (codificacaoAplicada / leiturasRealizadas) * 100
      : 0;

    return {
      leiturasRealizadas,
      codificacaoAplicada,
      indicador,
    };
  }, [baseScopeRecords, impedimentRecords]);

  // GRÁFICO - Aba "Geral": por RAZÃO (topo = qtd impedimentos, eixo X = número da razão, tooltip = relação de NL aplicada)
  const chartDataGeralPorRazao = useMemo(() => {
    if (!hasGenerated) return [];

    const rzMap = new Map<string, {
      razaoPad: string;
      razaoLabel: string;
      quantidade: number;
      notasMap: Map<string, number>;
    }>();

    impedimentRecords.forEach((r) => {
      const rzPad = String(r.rz || '01').padStart(2, '0');
      const rzLabel = formatRazaoSemPrefixo(r.rz || '1');
      if (!rzMap.has(rzPad)) {
        rzMap.set(rzPad, {
          razaoPad: rzPad,
          razaoLabel: rzLabel,
          quantidade: 0,
          notasMap: new Map<string, number>(),
        });
      }
      const item = rzMap.get(rzPad)!;
      item.quantidade += 1;
      const nl = String(r.nl || '').trim();
      if (nl) {
        item.notasMap.set(nl, (item.notasMap.get(nl) || 0) + 1);
      }
    });

    return Array.from(rzMap.values())
      .map((item) => ({
        name: item.razaoLabel,
        razaoPad: item.razaoPad,
        quantidade: item.quantidade,
        notasDetalhadas: Array.from(item.notasMap.entries())
          .map(([nl, qtd]) => ({ nl, qtd }))
          .sort((a, b) => b.qtd - a.qtd),
      }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }, [impedimentRecords, hasGenerated]);

  // GRÁFICO - Aba "Por Nota": por NL (topo = qtd impedimentos, eixo X = código NL, tooltip = Matrícula e qtd)
  const chartDataPorNota = useMemo(() => {
    if (!hasGenerated) return [];

    const nlMap = new Map<string, {
      nl: string;
      quantidade: number;
      matriculasMap: Map<string, number>;
    }>();

    impedimentRecords.forEach((r) => {
      const nl = String(r.nl || '').trim();
      if (!nl) return;
      if (!nlMap.has(nl)) {
        nlMap.set(nl, {
          nl,
          quantidade: 0,
          matriculasMap: new Map<string, number>(),
        });
      }
      const item = nlMap.get(nl)!;
      item.quantidade += 1;
      const matr = String(r.matr || 'SEM_MATR').trim();
      item.matriculasMap.set(matr, (item.matriculasMap.get(matr) || 0) + 1);
    });

    return Array.from(nlMap.values())
      .map((item) => ({
        name: item.nl,
        nl: item.nl,
        quantidade: item.quantidade,
        matriculasDetalhadas: Array.from(item.matriculasMap.entries())
          .map(([matr, qtd]) => ({ matr, qtd }))
          .sort((a, b) => b.qtd - a.qtd),
      }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }, [impedimentRecords, hasGenerated]);

  // GRÁFICO - Aba "Por Tipo": por TIPO (topo = qtd impedimentos, eixo X = TIPO, tooltip = Matrícula e qtd)
  const chartDataPorTipo = useMemo(() => {
    if (!hasGenerated) return [];

    const tipoMap = new Map<string, {
      tipo: string;
      quantidade: number;
      matriculasMap: Map<string, number>;
    }>();

    impedimentRecords.forEach((r) => {
      const tipo = String(r.tipo || 'NÃO INFORMADO').trim().toUpperCase() || 'NÃO INFORMADO';
      if (!tipoMap.has(tipo)) {
        tipoMap.set(tipo, {
          tipo,
          quantidade: 0,
          matriculasMap: new Map<string, number>(),
        });
      }
      const item = tipoMap.get(tipo)!;
      item.quantidade += 1;
      const matr = String(r.matr || 'SEM_MATR').trim();
      item.matriculasMap.set(matr, (item.matriculasMap.get(matr) || 0) + 1);
    });

    return Array.from(tipoMap.values())
      .map((item) => ({
        name: item.tipo,
        tipo: item.tipo,
        quantidade: item.quantidade,
        matriculasDetalhadas: Array.from(item.matriculasMap.entries())
          .map(([matr, qtd]) => ({ matr, qtd }))
          .sort((a, b) => b.qtd - a.qtd),
      }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }, [impedimentRecords, hasGenerated]);

  // Dados estruturados da tabela "Relação de dados apurados" com PERIODO SEM LEITURA
  const tableRowsAll = useMemo(() => {
    if (!hasGenerated) return [];

    return impedimentRecords
      .map((r) => {
        const inst = String(r.instalacao || '').trim();
        const ano = Number(r.Ano) || 0;
        const mesNum = MONTH_ORDER[String(r.Mes || '').trim().toUpperCase()] || 0;

        let periodoSemLeitura = 1;
        if (inst && ano > 0 && mesNum > 0) {
          const impMonths = instImpedimentoMonthsMap.get(inst);
          const startIdx = ano * 12 + (mesNum - 1);
          let streak = 0;
          let cursor = startIdx;
          while (impMonths && impMonths.has(cursor)) {
            streak += 1;
            cursor -= 1;
          }
          periodoSemLeitura = Math.max(1, streak);
        }

        return {
          ano,
          mesNum,
          anoMes: formatAnoMesNome(r.Mes, r.Ano),
          razao: String(r.rz ?? '').trim() || '—',
          ul: r.rz_ul_lv !== undefined && r.rz_ul_lv !== null ? String(r.rz_ul_lv) : '—',
          instalacao: inst || '—',
          medidor: String(r.medidor || '').trim() || '—',
          reg: r.reg !== undefined && r.reg !== null && String(r.reg).trim() !== '' ? String(r.reg).trim() : '—',
          matr: String(r.matr || '').trim() || '—',
          nl: String(r.nl || '').trim() || '—',
          endereco: String(r.endereco || '').trim() || '—',
          periodoSemLeitura,
        };
      })
      .sort((a, b) => {
        if (b.periodoSemLeitura !== a.periodoSemLeitura) {
          return b.periodoSemLeitura - a.periodoSemLeitura;
        }
        if (b.ano !== a.ano) return b.ano - a.ano;
        if (b.mesNum !== a.mesNum) return b.mesNum - a.mesNum;
        const cmpRz = a.razao.localeCompare(b.razao, undefined, { numeric: true });
        if (cmpRz !== 0) return cmpRz;
        return a.instalacao.localeCompare(b.instalacao, undefined, { numeric: true });
      });
  }, [impedimentRecords, hasGenerated, instImpedimentoMonthsMap]);

  // GRÁFICO - Aba "Por Tempo de Impedimento": por PERIODO SEM LEITURA (topo = qtd impedimentos, eixo X = tempo, tooltip = NL, Matrícula e qtd)
  const chartDataPorTempo = useMemo(() => {
    if (!hasGenerated) return [];

    const tempoMap = new Map<number, {
      periodo: number;
      quantidade: number;
      detalhesMap: Map<string, { nl: string; matr: string; qtd: number }>;
    }>();

    tableRowsAll.forEach((row) => {
      const p = row.periodoSemLeitura;
      if (!tempoMap.has(p)) {
        tempoMap.set(p, {
          periodo: p,
          quantidade: 0,
          detalhesMap: new Map(),
        });
      }
      const item = tempoMap.get(p)!;
      item.quantidade += 1;

      const nl = row.nl || '—';
      const matr = row.matr || 'SEM_MATR';
      const detailKey = `${nl}|||${matr}`;
      if (!item.detalhesMap.has(detailKey)) {
        item.detalhesMap.set(detailKey, { nl, matr, qtd: 0 });
      }
      item.detalhesMap.get(detailKey)!.qtd += 1;
    });

    return Array.from(tempoMap.values())
      .map((item) => ({
        name: String(item.periodo),
        periodo: item.periodo,
        quantidade: item.quantidade,
        detalhes: Array.from(item.detalhesMap.values()).sort((a, b) => {
          if (b.qtd !== a.qtd) return b.qtd - a.qtd;
          const cmpNl = a.nl.localeCompare(b.nl, undefined, { numeric: true });
          if (cmpNl !== 0) return cmpNl;
          return a.matr.localeCompare(b.matr, undefined, { numeric: true });
        }),
      }))
      .sort((a, b) => a.periodo - b.periodo);
  }, [tableRowsAll, hasGenerated]);

  // Opções para os filtros adicionais acima da tabela
  const opcoesTabelaNl = useMemo(() => {
    const set = new Set<string>();
    tableRowsAll.forEach((row) => {
      if (row.nl && row.nl !== '—') set.add(row.nl);
    });
    return Array.from(set).sort((a, b) => Number(a) - Number(b));
  }, [tableRowsAll]);

  const opcoesTabelaPeriodo = useMemo(() => {
    const set = new Set<number>();
    tableRowsAll.forEach((row) => {
      set.add(row.periodoSemLeitura);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [tableRowsAll]);

  // Tabela filtrada pelos filtros adicionais (Nota de Leiturista e PERIODO SEM LEITURA)
  const filteredTableRows = useMemo(() => {
    return tableRowsAll.filter((row) => {
      if (filtroTabelaNl && row.nl !== filtroTabelaNl) return false;
      if (filtroTabelaPeriodo && String(row.periodoSemLeitura) !== filtroTabelaPeriodo) return false;
      return true;
    });
  }, [tableRowsAll, filtroTabelaNl, filtroTabelaPeriodo]);

  const paginatedTableRows = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredTableRows.slice(start, start + PAGE_SIZE);
  }, [filteredTableRows, page]);

  const totalPages = Math.ceil(filteredTableRows.length / PAGE_SIZE) || 1;

  const resumoFiltrosTexto = useMemo(() => {
    const anoTxt = filtroAno ? `Ano: ${filtroAno}` : 'Ano: Todos';
    const mesTxt = filtroMes ? `Mês: ${filtroMes}` : 'Mês: Todos';
    const rzTxt = filtroRz ? `Razão: ${filtroRz}` : 'Razão: Todas';
    const ulTxt = filtroUl ? `UL: ${filtroUl}` : 'UL: Todas';
    const matrTxt = filtroMatr ? `Matrícula: ${filtroMatr}` : 'Matrícula: Todas';
    const nlTxt = filtroNl ? `Nota de Leiturista: ${filtroNl}` : 'Nota de Leiturista: Todas';
    return `Parâmetros: ${anoTxt} | ${mesTxt} | ${rzTxt} | ${ulTxt} | ${matrTxt} | ${nlTxt} • Impedimentos encontrados: ${filteredTableRows.length}`;
  }, [filtroAno, filtroMes, filtroRz, filtroUl, filtroMatr, filtroNl, filteredTableRows]);

  // Exportar em Excel
  const exportToExcel = async () => {
    if (filteredTableRows.length === 0) return;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'SAL - Sistema de Análise de Leitura';
    wb.created = new Date();

    const ws = wb.addWorksheet('Controle_de_Impedimentos');
    const now = new Date();

    ws.addRow(['SAL – Sistema de Análise de Leitura']);
    ws.addRow(['Relatório: 3.5. Controle de Impedimentos – Relação de dados apurados']);
    ws.addRow([`Data e Hora do Relatório: ${now.toLocaleString('pt-BR')}`]);
    ws.addRow([resumoFiltrosTexto]);
    ws.addRow([]);

    const headers = [
      'ANO/MÊS',
      'RAZÃO',
      'UL',
      'INSTALAÇÃO',
      'MEDIDOR',
      'REG',
      'MATR',
      'NL',
      'ENDEREÇO',
      'PERIODO SEM LEITURA',
    ];
    ws.addRow(headers);
    ws.views = [{ state: 'frozen', ySplit: 6 }];

    filteredTableRows.forEach((row) => {
      ws.addRow([
        row.anoMes,
        row.razao,
        row.ul,
        row.instalacao,
        row.medidor,
        row.reg,
        row.matr,
        row.nl,
        row.endereco,
        row.periodoSemLeitura,
      ]);
    });

    const colWidths = [16, 10, 14, 20, 18, 10, 12, 10, 44, 22];
    ws.columns = colWidths.map((width) => ({ width }));

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };

    for (let rIdx = 1; rIdx <= ws.rowCount; rIdx++) {
      const row = ws.getRow(rIdx);
      const isHeader = rIdx === 6;

      for (let cIdx = 1; cIdx <= headers.length; cIdx++) {
        const cell = row.getCell(cIdx);
        cell.border = thinBorder;

        if (rIdx === 1) {
          cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
        } else if (isHeader) {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        }
      }

      if (rIdx >= 1 && rIdx <= 5) {
        ws.mergeCells(rIdx, 1, rIdx, headers.length);
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SAL_Controle_Impedimentos_${now.toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportar em PDF
  const exportToPDF = () => {
    if (filteredTableRows.length === 0) return;

    exportPdfReport({
      title: '3.5. Controle de Impedimentos',
      subtitle: 'Relação de dados apurados que geraram impedimento de leitura',
      filters: resumoFiltrosTexto,
      filename: `SAL_Controle_Impedimentos_${new Date().toISOString().slice(0, 10)}`,
      orientation: 'landscape',
      tables: [
        {
          title: `Relação de dados apurados (${filteredTableRows.length} registros)`,
          headers: [
            'ANO/MÊS',
            'RAZÃO',
            'UL',
            'INSTALAÇÃO',
            'MEDIDOR',
            'REG',
            'MATR',
            'NL',
            'ENDEREÇO',
            'PERIODO SEM LEITURA',
          ],
          data: filteredTableRows.map((row) => [
            row.anoMes,
            row.razao,
            row.ul,
            row.instalacao,
            row.medidor,
            row.reg,
            row.matr,
            row.nl,
            row.endereco,
            row.periodoSemLeitura,
          ]),
        },
      ],
    });
  };

  return (
    <div className="space-y-8 animate-fade-in text-slate-100 print:p-0 pb-12">
      {/* 1) TÍTULO E DESCRIÇÃO DO MENU */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-red-600/20 text-red-400 border border-red-500/30">
            <Ban className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              3.5. Controle de Impedimentos
            </h1>
            <p className="text-xs text-slate-400">
              3.5. Controle de Impedimentos: Relação de locais aplicado como impedimentos e que necessitam maior atenção.
            </p>
          </div>
        </div>
      </div>

      {/* 2) FILTROS DO MENU */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl print:hidden">
        <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span>Selecione Filtros:</span>
        </div>

        <form onSubmit={handleGerar} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            {/* Ano */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Ano</label>
              <select
                value={filtroAno}
                onChange={(e) => setFiltroAno(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todos os Anos</option>
                {opcoesAnos.map((ano) => (
                  <option key={ano} value={String(ano)}>
                    {ano}
                  </option>
                ))}
              </select>
            </div>

            {/* Mês */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Mês</label>
              <select
                value={filtroMes}
                onChange={(e) => setFiltroMes(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todos os Meses</option>
                {opcoesMeses.map((mes) => (
                  <option key={mes} value={mes}>
                    {mes}
                  </option>
                ))}
              </select>
            </div>

            {/* Razão */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Razão</label>
              <select
                value={filtroRz}
                onChange={(e) => setFiltroRz(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todas as Razões</option>
                {opcoesRazoes.map((rz) => (
                  <option key={rz} value={rz}>
                    {rz}
                  </option>
                ))}
              </select>
            </div>

            {/* Unidade de Leitura (coluna UL) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                Unidade de Leitura
              </label>
              <select
                value={filtroUl}
                onChange={(e) => setFiltroUl(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todas as ULs</option>
                {opcoesUls.map((ul) => (
                  <option key={ul} value={ul}>
                    {ul}
                  </option>
                ))}
              </select>
            </div>

            {/* Matrícula */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Matrícula</label>
              <select
                value={filtroMatr}
                onChange={(e) => setFiltroMatr(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todas</option>
                {opcoesMatriculas.map((matr) => (
                  <option key={matr} value={matr}>
                    {matr}
                  </option>
                ))}
              </select>
            </div>

            {/* Nota de Leiturista (coluna NL) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                Nota de Leiturista
              </label>
              <select
                value={filtroNl}
                onChange={(e) => setFiltroNl(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todas as Notas</option>
                {opcoesNl.map((nl) => (
                  <option key={nl} value={nl}>
                    {nl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasGenerated && (
            <div className="pt-2 text-xs text-slate-300 font-mono bg-slate-900/50 p-2.5 rounded-lg border border-slate-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
              <span>{resumoFiltrosTexto}</span>
            </div>
          )}

          {/* 4) BOTÕES */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleNovaPesquisa}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Nova Pesquisa
            </button>
            <button
              type="submit"
              className="px-8 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98] flex items-center gap-2 cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" /> Gerar Relatório
            </button>
          </div>
        </form>
      </div>

      {hasGenerated && (
        <div className="space-y-8 animate-fade-in">
          {/* 5) CARDS (3 CARDS) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Card 1 — Leituras Realizadas */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Leituras Realizadas
                </span>
                <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-xl text-cyan-400">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                {cardsMetrics.leiturasRealizadas.toLocaleString('pt-BR')}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Quantidade Total de Instalações realizadas
              </p>
            </div>

            {/* Card 2 — Codificação aplicada */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Codificação aplicada
                </span>
                <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                  <Ban className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-red-400 font-mono tabular-nums">
                {cardsMetrics.codificacaoAplicada.toLocaleString('pt-BR')}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Quantidade Total de Impedimentos aplicados
              </p>
            </div>

            {/* Card 3 — Indicador */}
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Indicador
                </span>
                <div
                  className={`p-2 rounded-xl border ${
                    cardsMetrics.indicador > 0.50
                      ? 'bg-red-500/15 border-red-500/30 text-red-400'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  }`}
                >
                  <Percent className="w-4 h-4" />
                </div>
              </div>
              <div
                className={`text-2xl font-black font-mono tabular-nums ${
                  cardsMetrics.indicador > 0.50 ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {cardsMetrics.indicador.toFixed(2).replace('.', ',')}%
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Resultado Total de Impedimentos aplicados
              </p>
            </div>
          </div>

          {/* 6) GRÁFICO "RELAÇÃO GRÁFICO DE RESULTADOS" */}
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-cyan-400" />
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Relação Gráfico de Resultados
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  demonstrativo de resultado de impedimentos por razão
                </p>
              </div>

              {/* 4 Guias do Gráfico: Geral, Por Nota, Por Tipo, Por Tempo de Impedimento */}
              <div className="flex flex-wrap items-center gap-1 bg-[#0b0f19] p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setChartTab('geral')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartTab === 'geral'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Geral
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('nota')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartTab === 'nota'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Por Nota
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('tipo')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartTab === 'tipo'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Por Tipo
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('tempo')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartTab === 'tempo'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Por Tempo de Impedimento
                </button>
              </div>
            </div>

            <div className="h-80 w-full">
              {chartTab === 'geral' && (
                chartDataGeralPorRazao.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartDataGeralPorRazao}
                      margin={{ top: 28, right: 20, left: 20, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        stroke="#6b7280"
                        tickLine={false}
                        tick={{ fill: '#9ca3af', fontSize: 11, fontWeight: '600' }}
                        dy={10}
                      />
                      <YAxis hide />
                      <RechartsTooltip
                        cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            const notas = data.notasDetalhadas || [];
                            return (
                              <div className="bg-[#0b0f19] border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-2 min-w-[240px] max-w-[320px]">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                  <span className="font-bold text-white">Razão {data.name}</span>
                                  <span className="font-bold text-red-400 font-mono">{data.quantidade} total</span>
                                </div>
                                <div className="overflow-y-auto max-h-44 custom-scrollbar border border-slate-800 rounded-lg">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="bg-[#111827] text-slate-400 font-semibold border-b border-slate-800 uppercase">
                                      <tr>
                                        <th className="py-1 px-2.5">Nota (NL)</th>
                                        <th className="py-1 px-2.5 text-right">Qtd</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60 font-mono">
                                      {notas.map((n: { nl: string; qtd: number }, idx: number) => (
                                        <tr key={idx} className="hover:bg-slate-800/30">
                                          <td className="py-1 px-2.5 text-slate-200 font-bold">{n.nl}</td>
                                          <td className="py-1 px-2.5 text-right text-slate-200 font-bold">{n.qtd}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="quantidade" radius={[6, 6, 0, 0]} barSize={36}>
                        {chartDataGeralPorRazao.map((_, index) => (
                          <Cell
                            key={`cell-rz-${index}`}
                            fill={index === 0 ? '#ef4444' : index < 3 ? '#f97316' : '#0284c7'}
                          />
                        ))}
                        <LabelList
                          dataKey="quantidade"
                          position="top"
                          style={{ fill: '#e2e8f0', fontSize: 11, fontWeight: '700' }}
                          offset={8}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Nenhum impedimento encontrado para os filtros selecionados.
                  </div>
                )
              )}

              {chartTab === 'nota' && (
                chartDataPorNota.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartDataPorNota}
                      margin={{ top: 28, right: 20, left: 20, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        stroke="#6b7280"
                        tickLine={false}
                        tick={{ fill: '#9ca3af', fontSize: 11, fontWeight: '600' }}
                        dy={10}
                      />
                      <YAxis hide />
                      <RechartsTooltip
                        cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            const matrs = data.matriculasDetalhadas || [];
                            return (
                              <div className="bg-[#0b0f19] border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-2 min-w-[240px] max-w-[320px]">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                  <span className="font-bold text-white">NL: {data.nl}</span>
                                  <span className="font-bold text-red-400 font-mono">{data.quantidade} total</span>
                                </div>
                                <div className="overflow-y-auto max-h-44 custom-scrollbar border border-slate-800 rounded-lg">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="bg-[#111827] text-slate-400 font-semibold border-b border-slate-800 uppercase">
                                      <tr>
                                        <th className="py-1 px-2.5">Matrícula</th>
                                        <th className="py-1 px-2.5 text-right">Qtd</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60 font-mono">
                                      {matrs.map((m: { matr: string; qtd: number }, idx: number) => (
                                        <tr key={idx} className="hover:bg-slate-800/30">
                                          <td className="py-1 px-2.5 text-slate-200 font-bold">{m.matr}</td>
                                          <td className="py-1 px-2.5 text-right text-slate-200 font-bold">{m.qtd}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="quantidade" radius={[6, 6, 0, 0]} barSize={36}>
                        {chartDataPorNota.map((_, index) => (
                          <Cell
                            key={`cell-nl-${index}`}
                            fill={index === 0 ? '#ef4444' : index < 3 ? '#f97316' : '#0284c7'}
                          />
                        ))}
                        <LabelList
                          dataKey="quantidade"
                          position="top"
                          style={{ fill: '#e2e8f0', fontSize: 11, fontWeight: '700' }}
                          offset={8}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Nenhum código NL de impedimento encontrado para os filtros selecionados.
                  </div>
                )
              )}

              {chartTab === 'tipo' && (
                chartDataPorTipo.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartDataPorTipo}
                      margin={{ top: 28, right: 30, left: 20, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        stroke="#6b7280"
                        tickLine={false}
                        tick={{ fill: '#9ca3af', fontSize: 11, fontWeight: '600' }}
                        dy={10}
                      />
                      <YAxis hide />
                      <RechartsTooltip
                        cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            const matrs = data.matriculasDetalhadas || [];
                            return (
                              <div className="bg-[#0b0f19] border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-2 min-w-[240px] max-w-[320px]">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                  <span className="font-bold text-white">{data.tipo}</span>
                                  <span className="font-bold text-red-400 font-mono">{data.quantidade} total</span>
                                </div>
                                <div className="overflow-y-auto max-h-44 custom-scrollbar border border-slate-800 rounded-lg">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="bg-[#111827] text-slate-400 font-semibold border-b border-slate-800 uppercase">
                                      <tr>
                                        <th className="py-1 px-2.5">Matrícula</th>
                                        <th className="py-1 px-2.5 text-right">Qtd</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60 font-mono">
                                      {matrs.map((m: { matr: string; qtd: number }, idx: number) => (
                                        <tr key={idx} className="hover:bg-slate-800/30">
                                          <td className="py-1 px-2.5 text-slate-200 font-bold">{m.matr}</td>
                                          <td className="py-1 px-2.5 text-right text-slate-200 font-bold">{m.qtd}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="quantidade" radius={[6, 6, 0, 0]} barSize={48}>
                        {chartDataPorTipo.map((_, index) => (
                          <Cell
                            key={`cell-tp-${index}`}
                            fill={index === 0 ? '#ef4444' : index === 1 ? '#f97316' : '#0284c7'}
                          />
                        ))}
                        <LabelList
                          dataKey="quantidade"
                          position="top"
                          style={{ fill: '#e2e8f0', fontSize: 11, fontWeight: '700' }}
                          offset={8}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Nenhum impedimento por tipo encontrado para os filtros selecionados.
                  </div>
                )
              )}

              {chartTab === 'tempo' && (
                chartDataPorTempo.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartDataPorTempo}
                      margin={{ top: 28, right: 20, left: 20, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                      <XAxis
                        dataKey="name"
                        interval={0}
                        stroke="#6b7280"
                        tickLine={false}
                        tick={{ fill: '#9ca3af', fontSize: 11, fontWeight: '600' }}
                        dy={10}
                      />
                      <YAxis hide />
                      <RechartsTooltip
                        cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            const detalhes = data.detalhes || [];
                            return (
                              <div className="bg-[#0b0f19] border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-2 min-w-[270px] max-w-[360px]">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                  <span className="font-bold text-white">
                                    Período sem leitura: {data.periodo}
                                  </span>
                                  <span className="font-bold text-red-400 font-mono">
                                    {data.quantidade} total
                                  </span>
                                </div>
                                <div className="overflow-y-auto max-h-48 custom-scrollbar border border-slate-800 rounded-lg">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead className="bg-[#111827] text-slate-400 font-semibold border-b border-slate-800 uppercase">
                                      <tr>
                                        <th className="py-1 px-2.5">Nota (NL)</th>
                                        <th className="py-1 px-2.5">Matrícula</th>
                                        <th className="py-1 px-2.5 text-right">Qtd</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800/60 font-mono">
                                      {detalhes.map((d: { nl: string; matr: string; qtd: number }, idx: number) => (
                                        <tr key={idx} className="hover:bg-slate-800/30">
                                          <td className="py-1 px-2.5 text-slate-200 font-bold">{d.nl}</td>
                                          <td className="py-1 px-2.5 text-slate-200 font-bold">{d.matr}</td>
                                          <td className="py-1 px-2.5 text-right text-slate-200 font-bold">{d.qtd}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="quantidade" radius={[6, 6, 0, 0]} barSize={36}>
                        {chartDataPorTempo.map((_, index) => (
                          <Cell
                            key={`cell-tempo-${index}`}
                            fill={index === 0 ? '#0284c7' : index < 3 ? '#f97316' : '#ef4444'}
                          />
                        ))}
                        <LabelList
                          dataKey="quantidade"
                          position="top"
                          style={{ fill: '#e2e8f0', fontSize: 11, fontWeight: '700' }}
                          offset={8}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Nenhum impedimento encontrado para os filtros selecionados.
                  </div>
                )
              )}
            </div>
          </div>

          {/* 7) TABELA "RELAÇÃO DE DADOS APURADOS" + 8) FILTRO ADICIONAL + 9) EXPORTAÇÃO */}
          <div className="bg-[#111827] border border-slate-800 rounded-2xl shadow-xl overflow-hidden print:border print:border-slate-300 print:bg-white print:text-black">
            <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#0d1322] print:hidden">
              <div>
                <div className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  Relação de dados apurados
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Se trata dos dados que geraram impedimento
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* 8) FILTRO ADICIONAL NA TABELA: Nota de Leiturista e PERIODO SEM LEITURA */}
                <div className="flex items-center gap-1.5 bg-[#0b0f19] border border-slate-700 rounded-lg px-2.5 py-1.5">
                  <ListFilter className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                    Nota de Leiturista:
                  </span>
                  <select
                    value={filtroTabelaNl}
                    onChange={(e) => {
                      setFiltroTabelaNl(e.target.value);
                      setPage(1);
                    }}
                    className="bg-transparent text-xs text-slate-200 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#0b0f19]">Todas</option>
                    {opcoesTabelaNl.map((nl) => (
                      <option key={nl} value={nl} className="bg-[#0b0f19]">
                        {nl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 bg-[#0b0f19] border border-slate-700 rounded-lg px-2.5 py-1.5">
                  <ListFilter className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap">
                    PERIODO SEM LEITURA:
                  </span>
                  <select
                    value={filtroTabelaPeriodo}
                    onChange={(e) => {
                      setFiltroTabelaPeriodo(e.target.value);
                      setPage(1);
                    }}
                    className="bg-transparent text-xs text-slate-200 font-semibold focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#0b0f19]">Todos</option>
                    {opcoesTabelaPeriodo.map((p) => (
                      <option key={p} value={String(p)} className="bg-[#0b0f19]">
                        {p} {p === 1 ? 'mês' : 'meses'}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 9) EXPORTAÇÃO */}
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 hover:bg-emerald-600/30 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Exportar em Excel
                </button>
                <button
                  type="button"
                  onClick={exportToPDF}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 text-red-400 border border-red-600/30 hover:bg-red-600/30 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Exportar em PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#0b0f19] text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3.5 whitespace-nowrap">ANO/MÊS</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">RAZÃO</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">UL</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">INSTALAÇÃO</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">MEDIDOR</th>
                    <th className="py-3 px-3.5 text-center whitespace-nowrap">REG</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">MATR</th>
                    <th className="py-3 px-3.5 text-center whitespace-nowrap">NL</th>
                    <th className="py-3 px-3.5 whitespace-nowrap">ENDEREÇO</th>
                    <th className="py-3 px-3.5 text-center whitespace-nowrap">PERIODO SEM LEITURA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums text-slate-200">
                  {paginatedTableRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/40 transition-colors text-slate-200">
                      <td className="py-2.5 px-3.5 font-sans text-slate-200 whitespace-nowrap">{row.anoMes}</td>
                      <td className="py-2.5 px-3.5 text-slate-200">{row.razao}</td>
                      <td className="py-2.5 px-3.5 text-slate-200">{row.ul}</td>
                      <td className="py-2.5 px-3.5 text-slate-200 whitespace-nowrap">{row.instalacao}</td>
                      <td className="py-2.5 px-3.5 text-slate-200 whitespace-nowrap">{row.medidor}</td>
                      <td className="py-2.5 px-3.5 text-center text-slate-200">{row.reg}</td>
                      <td className="py-2.5 px-3.5 text-slate-200">{row.matr}</td>
                      <td className="py-2.5 px-3.5 text-center text-slate-200">{row.nl}</td>
                      <td className="py-2.5 px-3.5 font-sans text-slate-200 min-w-[220px]">{row.endereco}</td>
                      <td className="py-2.5 px-3.5 text-center text-slate-200">{row.periodoSemLeitura}</td>
                    </tr>
                  ))}
                  {paginatedTableRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500 font-sans">
                        Nenhum impedimento encontrado para os filtros selecionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredTableRows.length > PAGE_SIZE && (
              <div className="p-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 bg-[#0d1322] print:hidden">
                <div>
                  Página <span className="font-bold text-white">{page}</span> de{' '}
                  <span className="font-bold text-white">{totalPages}</span> ({filteredTableRows.length} registros no total)
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ControleImpedimentos;
