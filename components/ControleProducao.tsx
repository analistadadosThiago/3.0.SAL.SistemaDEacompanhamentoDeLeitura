import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { EXTENDED_IMPEDIMENTO_CODES, MONTH_ORDER } from '../types';
import { 
  TrendingUp, PlayCircle, RotateCcw, FileSpreadsheet, FileText,
  ChevronLeft, ChevronRight, Building2, Home, Trees, Ban, Percent,
  BarChart3, Users, DollarSign, Layers, ListFilter, Loader2,
  BookOpen, Download, Sparkles, Image as ImageIcon
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, Cell, LabelList
} from 'recharts';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import { parseDateParts } from './ControleHorario';

const EXTENDED_CODES_SET = new Set(EXTENDED_IMPEDIMENTO_CODES);
const PAGE_SIZE = 20;
const SPECIAL_MATRICULAS = new Set(['5JL', '5IL', '4NI']);

export const ControleProducao: React.FC = () => {
  const { records, loading, opcoesAnos, opcoesMatriculas, opcoesCiclos } = useData();

  // Filtros
  const [filtroAno, setFiltroAno] = useState<string>('');
  const [filtroCiclo, setFiltroCiclo] = useState<string>('');
  const [filtroMatr, setFiltroMatr] = useState<string>('');

  const [hasGenerated, setHasGenerated] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'quantidade' | 'pagamentos' | 'orientacoes'>('quantidade');
  const [pageQtd, setPageQtd] = useState<number>(1);
  const [pagePag, setPagePag] = useState<number>(1);

  const handleGerar = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setPageQtd(1);
    setPagePag(1);
    setHasGenerated(true);
  };

  const handleNovaPesquisa = () => {
    setFiltroAno('');
    setFiltroCiclo('');
    setFiltroMatr('');
    setHasGenerated(true);
    setPageQtd(1);
    setPagePag(1);
  };

  // Base filtrada bruta
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filtroAno && String(r.Ano) !== filtroAno) return false;
      if (filtroCiclo && String(r.ciclo ?? '') !== filtroCiclo) return false;
      if (filtroMatr && String(r.matr || '').trim() !== filtroMatr.trim()) return false;
      return true;
    });
  }, [records, filtroAno, filtroCiclo, filtroMatr]);

  // Agrupamento e somatório a partir do CICLO e da MATR
  const groupedData = useMemo(() => {
    const map = new Map<string, {
      ano: number;
      ciclo: string;
      matr: string;
      razoesSet: Set<string>;
      leit_urb: number;
      leit_povoado: number;
      leit_rural: number;
      impedimentos: number;
    }>();

    filteredRecords.forEach((r) => {
      const ano = r.Ano || 2026;
      const ciclo = r.ciclo !== undefined && r.ciclo !== null && String(r.ciclo).trim() !== ''
        ? String(r.ciclo)
        : 'PADRAO';
      const matr = String(r.matr || 'SEM_MATR').trim();
      const key = `${ano}_${ciclo}_${matr}`;

      if (!map.has(key)) {
        map.set(key, {
          ano,
          ciclo,
          matr,
          razoesSet: new Set<string>(),
          leit_urb: 0,
          leit_povoado: 0,
          leit_rural: 0,
          impedimentos: 0,
        });
      }

      const item = map.get(key)!;
      const rz = String(r.rz ?? '').trim();
      if (rz && rz !== '0' && rz !== '00') {
        item.razoesSet.add(rz.padStart(2, '0'));
      }

      const tipo = String(r.tipo || '').trim().toUpperCase();
      if (tipo === 'URBANO') {
        item.leit_urb += 1;
      } else if (tipo === 'POVOADO') {
        item.leit_povoado += 1;
      } else if (tipo === 'RURAL') {
        item.leit_rural += 1;
      }

      if (EXTENDED_CODES_SET.has(String(r.nl || '').trim())) {
        item.impedimentos += 1;
      }
    });

    return Array.from(map.values()).map((item) => {
      const leit_total = item.leit_urb + item.leit_povoado + item.leit_rural;
      const indicador = leit_total > 0 ? (item.impedimentos / leit_total) * 100 : 0;

      // 2. Regra da coluna "LEITURAS A PAGAR":
      //    - Soma a quantidade de leituras onde TIPO for igual a "Povoado" e "Urbano".
      //    - Desse somatório total, subtrai 8000 (mantendo 0 caso não ultrapasse 8000).
      const somaUrbPov = item.leit_urb + item.leit_povoado;
      const leiturasAPagar = somaUrbPov > 8000 ? (somaUrbPov - 8000) : 0;

      // PREMIAÇÃO: Se o INDICADOR for menor ou igual a 0,50%, é "R$ 100,00". Senão "N-OK".
      const isPremiado = indicador <= 0.50;
      const premiacao = isPremiado ? 'R$ 100,00' : 'N-OK';

      // 3. Regra da coluna "VALOR TOTAL" (Cálculo Híbrido):
      //    - Parte 1: LEITURAS A PAGAR * R$ 0,15
      //    - Parte 2: LEIT. RURAL * R$ 1,50
      //    - Soma Parte 1 + Parte 2 + R$ 100,00 (apenas se PREMIAÇÃO for "R$ 100,00")
      const parte1 = leiturasAPagar * 0.15;
      const parte2 = item.leit_rural * 1.50;
      const valorPremiacao = premiacao === 'R$ 100,00' ? 100.00 : 0.00;
      const valorCalculado = parte1 + parte2 + valorPremiacao;
      const valorTotal = `R$ ${valorCalculado.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      const razaoResumo = Array.from(item.razoesSet)
        .sort((a, b) => Number(a) - Number(b))
        .join(', ') || '—';

      return {
        ano: item.ano,
        ciclo: item.ciclo,
        matr: item.matr,
        razaoResumo,
        leit_urb: item.leit_urb,
        leit_povoado: item.leit_povoado,
        leit_rural: item.leit_rural,
        impedimentos: item.impedimentos,
        leit_total,
        indicador,
        leiturasAPagar,
        premiacao,
        valorCalculado,
        valorTotal,
      };
    }).sort((a, b) => b.indicador - a.indicador); // A ordenação da tabela deve ser sempre do maior valor de INDICADOR para o menor valor de INDICADOR
  }, [filteredRecords]);

  // Cards de resumo
  const cardsResumo = useMemo(() => {
    let urb = 0;
    let pov = 0;
    let rur = 0;
    let imp = 0;

    groupedData.forEach((row) => {
      urb += row.leit_urb;
      pov += row.leit_povoado;
      rur += row.leit_rural;
      imp += row.impedimentos;
    });

    const total = urb + pov + rur;
    const indicador = total > 0 ? (imp / total) * 100 : 0;

    return { urb, pov, rur, imp, total, indicador };
  }, [groupedData]);

  // Gráfico: Quantidade de impedimentos por Matrícula
  // Tooltip: Leit. Urbano, Leit. Povoado, Leit. Rural, Impedimentos, INDICADOR
  const chartDataMatricula = useMemo(() => {
    const matrMap = new Map<string, {
      matr: string;
      leit_urb: number;
      leit_povoado: number;
      leit_rural: number;
      impedimentos: number;
      total: number;
    }>();

    groupedData.forEach((row) => {
      if (!matrMap.has(row.matr)) {
        matrMap.set(row.matr, {
          matr: row.matr,
          leit_urb: 0,
          leit_povoado: 0,
          leit_rural: 0,
          impedimentos: 0,
          total: 0,
        });
      }
      const item = matrMap.get(row.matr)!;
      item.leit_urb += row.leit_urb;
      item.leit_povoado += row.leit_povoado;
      item.leit_rural += row.leit_rural;
      item.impedimentos += row.impedimentos;
      item.total += row.leit_total;
    });

    return Array.from(matrMap.values())
      .map((item) => {
        const indicador = item.total > 0 ? (item.impedimentos / item.total) * 100 : 0;
        return {
          ...item,
          name: item.matr,
          indicador,
        };
      })
      .sort((a, b) => b.impedimentos - a.impedimentos);
  }, [groupedData]);

  // Paginação Tabela 1: Quantidade de Leitura
  const paginatedQtd = useMemo(() => {
    const start = (pageQtd - 1) * PAGE_SIZE;
    return groupedData.slice(start, start + PAGE_SIZE);
  }, [groupedData, pageQtd]);

  const totalPagesQtd = Math.ceil(groupedData.length / PAGE_SIZE) || 1;

  // Paginação Tabela 2: Relação de Pagamentos
  const paginatedPag = useMemo(() => {
    const start = (pagePag - 1) * PAGE_SIZE;
    return groupedData.slice(start, start + PAGE_SIZE);
  }, [groupedData, pagePag]);

  const totalPagesPag = Math.ceil(groupedData.length / PAGE_SIZE) || 1;

  // Exportar Dados completos (aba "Dados Completos por leiturista" + abas por MATR com congelamento, cores, bordas, F/H e L/H)
  const exportControleProducaoExcel = async () => {
    if (filteredRecords.length === 0) return;

    const now = new Date();
    const dataHoraStr = now.toLocaleString('pt-BR');
    const dateSlug = now.toISOString().slice(0, 10);
    const cicloSlug = filtroCiclo ? `_${filtroCiclo.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';

    const formatMesNome = (rawMes: string): string => {
      const m = String(rawMes || '').trim();
      if (!m) return '';
      return m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
    };

    const parseTimeToMinutes = (timeStr: string): number | null => {
      if (!timeStr) return null;
      const clean = timeStr.trim().replace(/[hH]$/, '');
      if (!clean) return null;
      const parts = clean.split(/[:hH]/).filter((p) => p !== '');
      if (parts.length < 2) return null;
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (isNaN(h) || isNaN(m) || h < 0 || h > 47 || m < 0 || m > 59) return null;
      return h * 60 + m;
    };

    // Limites F/H (Falha Hora): abaixo de 06:44h (404 min) ou acima de 07:16h (436 min)
    // Entre 06:44h e 07:16h (inclusive) conta 0.
    const FH_MIN_MINUTES = 6 * 60 + 44; // 06:44h
    const FH_MAX_MINUTES = 7 * 60 + 16; // 07:16h

    // Agrupamento para as abas por MATR (ANO, MÊS, CICLO, MATR, RAZAO, UL)
    const groupMap = new Map<string, {
      ulKey: string;
      ano: number | string;
      mes: string;
      mesAno: string;
      ciclo: string;
      matr: string;
      razao: string;
      ul: string;
      leit_urb: number;
      leit_povoado: number;
      leit_rural: number;
      impedimentos: number;
      minTimeMin: number | null;
      maxTimeMin: number | null;
    }>();

    // Primeiro registro (menor HORA) por DATA e RAZÃO (respeitando ano/mês/ciclo/matrícula)
    const firstByMatrDateRazao = new Map<string, { minTime: number; ulKey: string }>();

    filteredRecords.forEach((r) => {
      const ano = r.Ano || '';
      const mes = String(r.Mes ?? '').trim();
      const mesNome = formatMesNome(mes);
      const mesAno = mesNome && ano ? `${mesNome}/${ano}` : (mesNome || String(ano) || '—');
      const ciclo = r.ciclo !== undefined && r.ciclo !== null && String(r.ciclo).trim() !== ''
        ? String(r.ciclo)
        : 'PADRAO';
      const matr = String(r.matr || 'SEM_MATR').trim();
      const rzRaw = String(r.rz ?? '').trim();
      const razao = rzRaw ? (/^\d+$/.test(rzRaw) ? rzRaw.padStart(2, '0') : rzRaw) : '—';
      const ul = r.rz_ul_lv !== undefined && r.rz_ul_lv !== null ? String(r.rz_ul_lv) : '';

      const ulKey = `${ano}|||${mes.toUpperCase()}|||${ciclo}|||${matr}|||${razao}|||${ul}`;
      if (!groupMap.has(ulKey)) {
        groupMap.set(ulKey, {
          ulKey,
          ano,
          mes,
          mesAno,
          ciclo,
          matr,
          razao,
          ul,
          leit_urb: 0,
          leit_povoado: 0,
          leit_rural: 0,
          impedimentos: 0,
          minTimeMin: null,
          maxTimeMin: null,
        });
      }

      const itemUl = groupMap.get(ulKey)!;

      const tipo = String(r.tipo || '').trim().toUpperCase();
      if (tipo === 'URBANO') {
        itemUl.leit_urb += 1;
      } else if (tipo === 'POVOADO') {
        itemUl.leit_povoado += 1;
      } else if (tipo === 'RURAL') {
        itemUl.leit_rural += 1;
      }

      if (EXTENDED_CODES_SET.has(String(r.nl || '').trim())) {
        itemUl.impedimentos += 1;
      }

      const tMin = parseTimeToMinutes(String(r.hora_original || ''));
      if (tMin !== null) {
        if (itemUl.minTimeMin === null || tMin < itemUl.minTimeMin) {
          itemUl.minTimeMin = tMin;
        }
        if (itemUl.maxTimeMin === null || tMin > itemUl.maxTimeMin) {
          itemUl.maxTimeMin = tMin;
        }

        const rawData = String(r.data_original || '').trim();
        const dParts = parseDateParts(rawData);
        const dateKey = dParts
          ? `${dParts.year}-${String(dParts.month).padStart(2, '0')}-${String(dParts.day).padStart(2, '0')}`
          : (rawData || 'SEM_DATA');
        const dateRazaoKey = `${ano}|||${mes.toUpperCase()}|||${ciclo}|||${matr}|||${razao}|||${dateKey}`;
        const prevFirst = firstByMatrDateRazao.get(dateRazaoKey);
        if (!prevFirst || tMin < prevFirst.minTime) {
          firstByMatrDateRazao.set(dateRazaoKey, { minTime: tMin, ulKey });
        }
      }
    });

    const calcLeiturasAPagar = (urb: number, povoado: number, rural: number, imp: number) => {
      return Math.max(0, (urb + povoado) - 8000 - imp + rural);
    };

    // Contabiliza F/H = 1 na UL do primeiro registro (menor HORA) de cada DATA + RAZÃO
    // quando esse horário for < 06:44h ou > 07:16h (entre 06:44h e 07:16h inclusive = 0).
    const fhByUlKey = new Map<string, number>();
    firstByMatrDateRazao.forEach(({ minTime, ulKey }) => {
      if (minTime < FH_MIN_MINUTES || minTime > FH_MAX_MINUTES) {
        fhByUlKey.set(ulKey, (fhByUlKey.get(ulKey) || 0) + 1);
      }
    });

    const allRows = Array.from(groupMap.values()).map((item) => {
      const leit_total = item.leit_urb + item.leit_povoado + item.leit_rural;
      const indicador = leit_total > 0 ? (item.impedimentos / leit_total) * 100 : 0;
      const leiturasAPagar = calcLeiturasAPagar(
        item.leit_urb,
        item.leit_povoado,
        item.leit_rural,
        item.impedimentos
      );

      const fh = fhByUlKey.get(item.ulKey) || 0;

      // L/H: mesma lógica de tempo do menu 4.1 Controle de Tempo por UL (maxHora - minHora)
      const tempoGastoMin =
        item.minTimeMin !== null && item.maxTimeMin !== null
          ? Math.max(0, item.maxTimeMin - item.minTimeMin)
          : 0;
      const tempoHoras = tempoGastoMin / 60;
      const lh = tempoHoras > 0 ? leit_total / tempoHoras : 0;

      return {
        ...item,
        leit_total,
        leiturasAPagar,
        indicador,
        fh,
        tempoHoras,
        lh,
      };
    });

    if (allRows.length === 0) return;

    // Agrupar linhas por MATR para gerar abas e alimentar "Dados Completos por leiturista" com os exatos totais de cada matrícula
    const byMatr = new Map<string, typeof allRows>();
    allRows.forEach((row) => {
      if (!byMatr.has(row.matr)) {
        byMatr.set(row.matr, []);
      }
      byMatr.get(row.matr)!.push(row);
    });

    const sortedMatrs = Array.from(byMatr.keys()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );

    const matrSummaries = sortedMatrs.map((matr) => {
      const matrRows = byMatr.get(matr)!.sort((a, b) => {
        const cmpAno = Number(a.ano || 0) - Number(b.ano || 0);
        if (cmpAno !== 0) return cmpAno;
        const ordA = MONTH_ORDER[a.mes.toUpperCase()] || 99;
        const ordB = MONTH_ORDER[b.mes.toUpperCase()] || 99;
        if (ordA !== ordB) return ordA - ordB;
        const cmpCiclo = a.ciclo.localeCompare(b.ciclo, undefined, { numeric: true });
        if (cmpCiclo !== 0) return cmpCiclo;
        const cmpRazao = a.razao.localeCompare(b.razao, undefined, { numeric: true });
        if (cmpRazao !== 0) return cmpRazao;
        return a.ul.localeCompare(b.ul, undefined, { numeric: true });
      });

      const ciclosSet = new Set<string>();
      const mesAnoMap = new Map<string, { ano: number; mesOrder: number; label: string }>();
      let totalUrb = 0;
      let totalPovoado = 0;
      let totalRural = 0;
      let totalLeit = 0;
      let totalImp = 0;
      let totalFh = 0;
      let totalTempoHoras = 0;
      let totalLeitComTempo = 0;

      matrRows.forEach((r) => {
        if (r.ciclo) ciclosSet.add(r.ciclo);
        if (r.mesAno && r.mesAno !== '—') {
          const mk = `${r.ano}|||${r.mes.toUpperCase()}`;
          if (!mesAnoMap.has(mk)) {
            mesAnoMap.set(mk, {
              ano: Number(r.ano) || 0,
              mesOrder: MONTH_ORDER[r.mes.toUpperCase()] || 99,
              label: r.mesAno,
            });
          }
        }
        totalUrb += r.leit_urb;
        totalPovoado += r.leit_povoado;
        totalRural += r.leit_rural;
        totalLeit += r.leit_total;
        totalImp += r.impedimentos;
        totalFh += r.fh;
        if (r.tempoHoras > 0) {
          totalTempoHoras += r.tempoHoras;
          totalLeitComTempo += r.leit_total;
        }
      });

      const totalPovUrb = totalUrb + totalPovoado;
      const totalIndicador = totalLeit > 0 ? (totalImp / totalLeit) * 100 : 0;
      const totalLeitAPagarMatr = calcLeiturasAPagar(totalUrb, totalPovoado, totalRural, totalImp);
      const totalLh = matrRows.reduce((acc, r) => acc + Number(r.lh.toFixed(1)), 0);

      const baseExtraPag = totalPovUrb > 8000 ? (totalPovUrb - 8000) : 0;
      const isPremiado = totalIndicador <= 0.50;
      const valorPremiacao = isPremiado ? 100.00 : 0.00;
      const valorCalculado = (baseExtraPag * 0.15) + (totalRural * 1.50) + valorPremiacao;
      const valorTotal = `R$ ${valorCalculado.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      const cicloResumo = Array.from(ciclosSet)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .join(', ') || 'PADRAO';

      const mesAnoResumo = Array.from(mesAnoMap.values())
        .sort((a, b) => (a.ano !== b.ano ? a.ano - b.ano : a.mesOrder - b.mesOrder))
        .map((m) => m.label)
        .join(', ') || '—';

      return {
        matr,
        matrRows,
        cicloResumo,
        mesAnoResumo,
        totalUrb,
        totalPovoado,
        totalRural,
        totalPovUrb,
        totalLeit,
        totalImp,
        totalFh,
        totalTempoHoras,
        totalLeitComTempo,
        totalLh,
        totalLeitAPagarMatr,
        totalIndicador,
        valorTotal,
      };
    });

    const wb = new ExcelJS.Workbook();
    const usedSheetNames = new Set<string>();

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };

    const headerFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFCE4D6' }, // Laranja claro
    };

    const totalFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2EFDA' }, // Verde claro (tema)
    };

    const infmRedFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFFC7CE' }, // Vermelho claro
    };

    const infmGreenFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2EFDA' }, // Verde claro
    };

    const TOOLTIP_FH =
      'Falha Hora: corresponde a horário de início de trabalho que possa ser caracterizado como falha.';
    const TOOLTIP_LH =
      'Leitura Hora: corresponde ao tempo de realização de registro de leitura de uma instalação para a outra.';

    const applySheetBordersAndFreeze = (
      ws: ExcelJS.Worksheet,
      colWidths: number[],
      hasTotalRow: boolean,
      rowFills?: Map<number, ExcelJS.Fill>
    ) => {
      ws.views = [{ state: 'frozen', ySplit: 6 }];
      ws.columns = colWidths.map((width) => ({ width }));

      const lastRowIdx = ws.rowCount;
      const colCount = colWidths.length;

      for (let rIdx = 1; rIdx <= lastRowIdx; rIdx++) {
        const row = ws.getRow(rIdx);
        const isHeader = rIdx === 6;
        const isTotal = hasTotalRow && rIdx === lastRowIdx;
        const customFill = rowFills?.get(rIdx);

        for (let cIdx = 1; cIdx <= colCount; cIdx++) {
          const cell = row.getCell(cIdx);
          cell.border = thinBorder;

          if (isHeader) {
            cell.font = { bold: true, color: { argb: 'FF000000' } };
            cell.fill = headerFill;
          } else if (isTotal) {
            cell.font = { bold: true, color: { argb: 'FF000000' } };
            cell.fill = totalFill;
          } else if (rIdx === 1) {
            cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
          } else if (customFill) {
            cell.fill = customFill;
            cell.font = { color: { argb: 'FF000000' } };
          }
        }

        if (rIdx >= 1 && rIdx <= 5 && colCount > 1) {
          ws.mergeCells(rIdx, 1, rIdx, colCount);
        }
      }
    };

    // 1) Aba: "Dados Completos por leiturista" (trazendo exatamente os totais de cada aba por matrícula)
    const dadosSheetName = 'Dados Completos por leiturista';
    usedSheetNames.add(dadosSheetName.toLowerCase());
    const wsDados = wb.addWorksheet(dadosSheetName);

    wsDados.addRow(['SAL – Sistema de Análise de Leitura']);
    wsDados.addRow(['Relatório: 3.3. Controle de Produção – Dados Completos por Leiturista']);
    wsDados.addRow([`Data e Hora do Relatório: ${dataHoraStr}`]);
    wsDados.addRow([`Filtros: Ciclo ${filtroCiclo || 'Todos'} | Ano ${filtroAno || 'Todos'} | Matrícula ${filtroMatr || 'Todas'}`]);
    wsDados.addRow([]);
    const dadosHeaderRow = wsDados.addRow([
      'CICLO',
      'MATR',
      'Leituras Urbanos',
      'Leituras Povoado',
      'Leituras Rural',
      'LEIT. TOTAL (Povoado + Urbano)',
      'LEIT. TOTAL (rural)',
      'Impedimentos',
      'INFM',
      'F/H',
      'OBSERVAÇÃO DE F/H',
      'L/H',
      'OBSERVAÇÃO DE L/H',
      'LEITURAS A PAGAR',
      'VALOR TOTAL',
    ]);
    dadosHeaderRow.getCell(10).note = TOOLTIP_FH;
    dadosHeaderRow.getCell(12).note = TOOLTIP_LH;

    const dadosRowFills = new Map<number, ExcelJS.Fill>();

    matrSummaries.forEach((s) => {
      const addedRow = wsDados.addRow([
        s.cicloResumo,
        s.matr,
        s.totalUrb,
        s.totalPovoado,
        s.totalRural,
        s.totalPovUrb,
        s.totalRural,
        s.totalImp,
        `${s.totalIndicador.toFixed(2).replace('.', ',')}%`,
        s.totalFh,
        '',
        Number(s.totalLh.toFixed(1)),
        '',
        s.totalLeitAPagarMatr,
        s.valorTotal,
      ]);
      addedRow.getCell(12).numFmt = '0.0';

      // 2) Regra de cor por INFM
      if (s.totalIndicador > 0.51) {
        dadosRowFills.set(addedRow.number, infmRedFill);
      } else if (s.totalIndicador <= 0.50) {
        dadosRowFills.set(addedRow.number, infmGreenFill);
      }
    });

    const totalDadosUrb = matrSummaries.reduce((acc, s) => acc + s.totalUrb, 0);
    const totalDadosPov = matrSummaries.reduce((acc, s) => acc + s.totalPovoado, 0);
    const totalDadosRur = matrSummaries.reduce((acc, s) => acc + s.totalRural, 0);
    const totalDadosPovUrb = totalDadosUrb + totalDadosPov;
    const totalDadosGeral = totalDadosPovUrb + totalDadosRur;
    const totalDadosImp = matrSummaries.reduce((acc, s) => acc + s.totalImp, 0);
    const totalDadosInfm = totalDadosGeral > 0 ? (totalDadosImp / totalDadosGeral) * 100 : 0;
    const totalDadosFh = matrSummaries.reduce((acc, s) => acc + s.totalFh, 0);
    const totalDadosLh = matrSummaries.reduce((acc, s) => acc + Number(s.totalLh.toFixed(1)), 0);
    const totalDadosLeitPagar = matrSummaries.reduce((acc, s) => acc + s.totalLeitAPagarMatr, 0);

    const dadosTotalRow = wsDados.addRow([
      'TOTAL',
      '',
      totalDadosUrb,
      totalDadosPov,
      totalDadosRur,
      totalDadosPovUrb,
      totalDadosRur,
      totalDadosImp,
      `${totalDadosInfm.toFixed(2).replace('.', ',')}%`,
      totalDadosFh,
      '',
      Number(totalDadosLh.toFixed(1)),
      '',
      totalDadosLeitPagar,
      '',
    ]);
    dadosTotalRow.getCell(12).numFmt = '0.0';

    applySheetBordersAndFreeze(
      wsDados,
      [24, 12, 18, 18, 16, 28, 20, 15, 12, 10, 26, 10, 26, 18, 16],
      true,
      dadosRowFills
    );

    // 5) Abas separadas por MATR com ordem exata de 16 colunas
    const headersMatr = [
      'MÊS/ANO',
      'CICLO',
      'MATR',
      'RAZAO',
      'UL',
      'LEIT. URB',
      'LEIT. POVOADO',
      'LEIT. RURAL',
      'LEIT. TOTAL',
      'IMPEDIMENTOS',
      'F/H',
      'OBSERVAÇÃO DE F/H',
      'L/H',
      'OBSERVAÇÃO DE L/H',
      'LEITURAS A PAGAR',
      'INDICADOR (%)',
    ];

    matrSummaries.forEach((s) => {
      // Sanitiza nome da aba para atender às restrições do Excel (máx 31 chars, sem : \ / ? * [ ])
      let baseName = s.matr.replace(/[:\\/?*\[\]]/g, '_').trim() || 'SEM_MATR';
      baseName = baseName.slice(0, 31);
      let sheetName = baseName;
      let suffix = 2;
      while (usedSheetNames.has(sheetName.toLowerCase())) {
        const suffixStr = `_${suffix}`;
        sheetName = `${baseName.slice(0, 31 - suffixStr.length)}${suffixStr}`;
        suffix += 1;
      }
      usedSheetNames.add(sheetName.toLowerCase());

      const ws = wb.addWorksheet(sheetName);
      ws.addRow(['SAL – Sistema de Análise de Leitura']);
      ws.addRow([`Relatório: 3.3. Controle de Produção – Matrícula ${s.matr}`]);
      ws.addRow([`Data e Hora do Relatório: ${dataHoraStr}`]);
      ws.addRow([`Filtros: Ciclo ${filtroCiclo || 'Todos'} | Ano ${filtroAno || 'Todos'} | Matrícula ${filtroMatr || 'Todas'}`]);
      ws.addRow([]);
      const headerRow = ws.addRow(headersMatr);
      headerRow.getCell(11).note = TOOLTIP_FH;
      headerRow.getCell(13).note = TOOLTIP_LH;

      s.matrRows.forEach((r) => {
        const dataRow = ws.addRow([
          r.mesAno,
          r.ciclo,
          r.matr,
          r.razao,
          r.ul,
          r.leit_urb,
          r.leit_povoado,
          r.leit_rural,
          r.leit_total,
          r.impedimentos,
          r.fh,
          '',
          Number(r.lh.toFixed(1)),
          '',
          r.leiturasAPagar,
          `${r.indicador.toFixed(2).replace('.', ',')}%`,
        ]);
        dataRow.getCell(13).numFmt = '0.0';
      });

      const totalRow = ws.addRow([
        'TOTAL',
        '',
        '',
        '',
        '',
        s.totalUrb,
        s.totalPovoado,
        s.totalRural,
        s.totalLeit,
        s.totalImp,
        s.totalFh,
        '',
        Number(s.totalLh.toFixed(1)),
        '',
        s.totalLeitAPagarMatr,
        `${s.totalIndicador.toFixed(2).replace('.', ',')}%`,
      ]);
      totalRow.getCell(13).numFmt = '0.0';

      applySheetBordersAndFreeze(
        ws,
        [16, 24, 12, 10, 14, 12, 16, 14, 14, 15, 10, 26, 10, 26, 18, 16],
        true
      );
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SAL_Dados_Completos_Controle_Producao${cicloSlug}_${dateSlug}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportar Dados de pagamento / Orientações
  const exportToExcel = async () => {
    const now = new Date();
    const dataHoraStr = now.toLocaleString('pt-BR');
    const dateSlug = now.toISOString().slice(0, 10);
    const cicloSlug = filtroCiclo ? `_${filtroCiclo.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';

    if (activeTab === 'orientacoes') {
      const titleRows = [
        ['SAL – Sistema de Análise de Leitura'],
        ['Relatório: 3.3. Controle de Produção – Orientações'],
        [`Data e Hora do Relatório: ${dataHoraStr}`],
        [],
      ];
      const headers = ['Relatório', 'Regra / Item', 'Descrição'];
      const rows = [
        ['Relação de Quantidade de Leitura', 'Intervalo de Razão', 'A divisão/controle deste relatório se dá sempre no intervalo do Razão 09 ao 08 (dentro do ciclo estabelecido).'],
        ['Relação de Quantidade de Leitura', 'Contabilização', 'São contabilizadas as quantidades de Leituras em Geral e o que é contabilizado como Impedimento (INFM).'],
        ['Relação de Quantidade de Leitura', 'Indicador', 'Tendo estes dados, é gerado o indicador de impedimentos.'],
        ['Relação de Pagamentos', 'Leit. Rural', 'É colocada a quantidade de Leitura rural realizada pelo leiturista (TIPO = Rural).'],
        ['Relação de Pagamentos', 'LEITURAS A PAGAR', 'Soma das leituras "Urbano" e "Povoado", subtraindo 8000 do total.'],
        ['Relação de Pagamentos', 'PREMIAÇÃO', 'Apto a receber R$ 100,00 quando o Indicador estiver abaixo de 0,50%. Caso contrário, não recebe.'],
      ];
      const ws = XLSX.utils.aoa_to_sheet([...titleRows, headers, ...rows]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Orientacoes');
      XLSX.writeFile(wb, `SAL_Orientacoes_Controle_Producao_${dateSlug}.xlsx`);
      return;
    }

    if (groupedData.length === 0) return;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Relacao_de_Pagamentos');

    ws.views = [{ state: 'frozen', ySplit: 6 }];

    const colWidths = [10, 26, 12, 14, 18, 16, 18];
    ws.columns = colWidths.map((width) => ({ width }));

    ws.addRow(['SAL – Sistema de Análise de Leitura']);
    ws.addRow(['Relatório: 3.3. Controle de Produção – Relação de Pagamentos']);
    ws.addRow([`Data e Hora do Relatório: ${dataHoraStr}`]);
    ws.addRow([`Filtros (Base CICLO): Ciclo ${filtroCiclo || 'Todos'} | Ano ${filtroAno || 'Todos'} | Matrícula ${filtroMatr || 'Todas'}`]);
    ws.addRow([]);
    ws.addRow([
      'ANO',
      'CICLO',
      'MATR',
      'LEIT. RURAL',
      'LEITURAS A PAGAR',
      'PREMIAÇÃO',
      'VALOR TOTAL',
    ]);

    groupedData.forEach((r) => {
      ws.addRow([
        r.ano,
        r.ciclo,
        r.matr,
        r.leit_rural,
        r.leiturasAPagar,
        r.premiacao,
        r.valorTotal,
      ]);
    });

    const totalLeitRural = groupedData.reduce((acc, r) => acc + r.leit_rural, 0);
    const totalLeiturasAPagar = groupedData.reduce((acc, r) => acc + r.leiturasAPagar, 0);

    ws.addRow([
      'TOTAL',
      '',
      '',
      totalLeitRural,
      totalLeiturasAPagar,
      '',
      '',
    ]);

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      left: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'thin', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: 'FF000000' } },
    };

    const orangeHeaderFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF4B084' }, // Laranja
    };

    const lastRowIdx = ws.rowCount;
    const colCount = colWidths.length;

    for (let rIdx = 1; rIdx <= lastRowIdx; rIdx++) {
      const row = ws.getRow(rIdx);
      const isHeader = rIdx === 6;
      const isTotal = rIdx === lastRowIdx;

      for (let cIdx = 1; cIdx <= colCount; cIdx++) {
        const cell = row.getCell(cIdx);
        cell.border = thinBorder;

        if (isHeader) {
          cell.font = { bold: true, color: { argb: 'FF000000' } };
          cell.fill = orangeHeaderFill;
        } else if (isTotal) {
          cell.font = { bold: true, color: { argb: 'FF000000' } };
        } else if (rIdx === 1) {
          cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
        }
      }

      if (rIdx >= 1 && rIdx <= 5) {
        ws.mergeCells(rIdx, 1, rIdx, colCount);
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SAL_Relacao_Pagamentos${cicloSlug}_${dateSlug}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportar imagem JPEG com TOTAL por leiturista + frase dinâmica de ciclo e razões (sem coluna UL)
  const exportToJPEG = () => {
    if (filteredRecords.length === 0) return;

    const matrMap = new Map<string, {
      ciclo: string;
      matr: string;
      leit_urb: number;
      leit_povoado: number;
      leit_rural: number;
      impedimentos: number;
    }>();

    const ciclosSet = new Set<string>();
    const razoesByMesAno = new Map<string, {
      ano: number;
      mesOrder: number;
      mesAnoLabel: string;
      razoesSet: Set<string>;
    }>();

    filteredRecords.forEach((r) => {
      const ciclo = r.ciclo !== undefined && r.ciclo !== null && String(r.ciclo).trim() !== ''
        ? String(r.ciclo)
        : 'PADRAO';
      const matr = String(r.matr || 'SEM_MATR').trim();
      const rzRaw = String(r.rz ?? '').trim();
      const mesRaw = String(r.Mes ?? '').trim();
      const anoNum = Number(r.Ano) || 0;

      if (ciclo && ciclo !== 'PADRAO') {
        ciclosSet.add(ciclo);
      }
      if (rzRaw && rzRaw !== '0' && rzRaw !== '00') {
        const rzFormatted = /^\d+$/.test(rzRaw) ? rzRaw.padStart(2, '0') : rzRaw;
        const mesNome = mesRaw
          ? mesRaw.charAt(0).toUpperCase() + mesRaw.slice(1).toLowerCase()
          : '';
        const mesAnoLabel = mesNome && anoNum ? `${mesNome}/${anoNum}` : (mesNome || String(anoNum) || '—');
        const mesOrder = MONTH_ORDER[mesRaw.toUpperCase()] || 99;
        const mesKey = `${anoNum}|||${mesNome.toUpperCase()}`;

        if (!razoesByMesAno.has(mesKey)) {
          razoesByMesAno.set(mesKey, {
            ano: anoNum,
            mesOrder,
            mesAnoLabel,
            razoesSet: new Set<string>(),
          });
        }
        razoesByMesAno.get(mesKey)!.razoesSet.add(rzFormatted);
      }

      const key = `${ciclo}|||${matr}`;
      if (!matrMap.has(key)) {
        matrMap.set(key, {
          ciclo,
          matr,
          leit_urb: 0,
          leit_povoado: 0,
          leit_rural: 0,
          impedimentos: 0,
        });
      }

      const item = matrMap.get(key)!;
      const tipo = String(r.tipo || '').trim().toUpperCase();
      if (tipo === 'URBANO') {
        item.leit_urb += 1;
      } else if (tipo === 'POVOADO') {
        item.leit_povoado += 1;
      } else if (tipo === 'RURAL') {
        item.leit_rural += 1;
      }

      if (EXTENDED_CODES_SET.has(String(r.nl || '').trim())) {
        item.impedimentos += 1;
      }
    });

    const rows = Array.from(matrMap.values())
      .map((item) => {
        const leit_total = item.leit_urb + item.leit_povoado + item.leit_rural;
        const indicador = leit_total > 0 ? (item.impedimentos / leit_total) * 100 : 0;
        return {
          ciclo: item.ciclo,
          matr: item.matr,
          leit_urb: item.leit_urb,
          leit_povoado: item.leit_povoado,
          leit_rural: item.leit_rural,
          leit_total,
          impedimentos: item.impedimentos,
          indicador,
        };
      })
      .sort((a, b) => b.indicador - a.indicador);

    if (rows.length === 0) return;

    const totalUrb = rows.reduce((acc, r) => acc + r.leit_urb, 0);
    const totalPovoado = rows.reduce((acc, r) => acc + r.leit_povoado, 0);
    const totalRural = rows.reduce((acc, r) => acc + r.leit_rural, 0);
    const totalLeit = rows.reduce((acc, r) => acc + r.leit_total, 0);
    const totalImp = rows.reduce((acc, r) => acc + r.impedimentos, 0);
    const totalIndicador = totalLeit > 0 ? (totalImp / totalLeit) * 100 : 0;

    const ciclosTexto = filtroCiclo
      ? filtroCiclo
      : (Array.from(ciclosSet).sort().join(', ') || 'Todos');

    const razoesPorMesParts = Array.from(razoesByMesAno.values())
      .sort((a, b) => {
        if (a.ano !== b.ano) return a.ano - b.ano;
        if (a.mesOrder !== b.mesOrder) return a.mesOrder - b.mesOrder;
        return a.mesAnoLabel.localeCompare(b.mesAnoLabel);
      })
      .map((g) => {
        const razoesList = Array.from(g.razoesSet)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .join(', ');
        return `${g.mesAnoLabel} -> ${razoesList}`;
      });

    const razoesPorMesTexto =
      razoesPorMesParts.length === 0
        ? '—'
        : razoesPorMesParts.length === 1
        ? razoesPorMesParts[0]
        : `${razoesPorMesParts.slice(0, -1).join(', ')} e ${razoesPorMesParts[razoesPorMesParts.length - 1]}`;

    const footerSentence = `Dados referente ao ciclo ${ciclosTexto}, especificamente aos razões: ${razoesPorMesTexto}.`;

    const cols = [
      { label: 'CICLO', width: 230, align: 'left' as const },
      { label: 'MATR', width: 100, align: 'left' as const },
      { label: 'LEIT. URB', width: 115, align: 'right' as const },
      { label: 'LEIT. POVOADO', width: 140, align: 'right' as const },
      { label: 'LEIT. RURAL', width: 120, align: 'right' as const },
      { label: 'LEIT. TOTAL', width: 120, align: 'right' as const },
      { label: 'IMPEDIMENTOS', width: 130, align: 'right' as const },
      { label: 'INDICADOR (%)', width: 130, align: 'right' as const },
    ];

    const paddingX = 28;
    const tableWidth = cols.reduce((sum, c) => sum + c.width, 0);
    const canvasWidth = tableWidth + paddingX * 2;
    const headerBlockHeight = 82;
    const rowHeight = 32;
    const headerRowHeight = 36;
    const tableHeight = headerRowHeight + (rows.length + 1) * rowHeight;

    // Medir quebra de linha da frase final
    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d')!;
    measureCtx.font = '600 13px Inter, Arial, sans-serif';
    const words = footerSentence.split(' ');
    const footerLines: string[] = [];
    let currentLine = '';
    words.forEach((word) => {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (measureCtx.measureText(testLine).width > tableWidth) {
        if (currentLine) footerLines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    });
    if (currentLine) footerLines.push(currentLine);

    const footerHeight = 28 + footerLines.length * 20 + 20;
    const canvasHeight = headerBlockHeight + tableHeight + footerHeight;

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth * scale;
    canvas.height = canvasHeight * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    // Fundo branco limpo para JPEG
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Cabeçalho superior
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, canvasWidth, 64);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px Inter, Arial, sans-serif';
    ctx.fillText('SAL – Sistema de Análise de Leitura • Controle de Produção', paddingX, 28);

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'normal 12px Inter, Arial, sans-serif';
    const now = new Date();
    ctx.fillText(
      `Resumo Total por Leiturista • Emissão: ${now.toLocaleString('pt-BR')}`,
      paddingX,
      48
    );

    const startY = headerBlockHeight;

    // Desenha cabeçalho da tabela (Laranja Claro)
    let curX = paddingX;
    ctx.fillStyle = '#FCE4D6';
    ctx.fillRect(paddingX, startY, tableWidth, headerRowHeight);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;

    cols.forEach((col) => {
      ctx.strokeRect(curX, startY, col.width, headerRowHeight);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 11.5px Inter, Arial, sans-serif';
      ctx.textAlign = col.align;
      const textX = col.align === 'right' ? curX + col.width - 10 : curX + 10;
      ctx.fillText(col.label, textX, startY + 22);
      curX += col.width;
    });

    // Linhas de dados por leiturista
    rows.forEach((r, idx) => {
      const y = startY + headerRowHeight + idx * rowHeight;
      ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      ctx.fillRect(paddingX, y, tableWidth, rowHeight);

      const values = [
        r.ciclo,
        r.matr,
        r.leit_urb.toLocaleString('pt-BR'),
        r.leit_povoado.toLocaleString('pt-BR'),
        r.leit_rural.toLocaleString('pt-BR'),
        r.leit_total.toLocaleString('pt-BR'),
        r.impedimentos.toLocaleString('pt-BR'),
        `${r.indicador.toFixed(2).replace('.', ',')}%`,
      ];

      let x = paddingX;
      cols.forEach((col, cIdx) => {
        ctx.strokeStyle = '#94A3B8';
        ctx.strokeRect(x, y, col.width, rowHeight);

        if (cIdx === 7) {
          ctx.fillStyle = r.indicador > 0.50 ? '#DC2626' : '#059669';
          ctx.font = 'bold 11.5px Inter, Arial, sans-serif';
        } else if (cIdx === 1 || cIdx === 5) {
          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 11.5px Inter, Arial, sans-serif';
        } else {
          ctx.fillStyle = '#1E293B';
          ctx.font = 'normal 11.5px Inter, Arial, sans-serif';
        }

        ctx.textAlign = col.align;
        const textX = col.align === 'right' ? x + col.width - 10 : x + 10;
        ctx.fillText(values[cIdx], textX, y + 20);
        x += col.width;
      });
    });

    // Linha TOTAL (Verde Claro)
    const totalY = startY + headerRowHeight + rows.length * rowHeight;
    ctx.fillStyle = '#E2EFDA';
    ctx.fillRect(paddingX, totalY, tableWidth, rowHeight);

    const totalValues = [
      'TOTAL',
      '',
      totalUrb.toLocaleString('pt-BR'),
      totalPovoado.toLocaleString('pt-BR'),
      totalRural.toLocaleString('pt-BR'),
      totalLeit.toLocaleString('pt-BR'),
      totalImp.toLocaleString('pt-BR'),
      `${totalIndicador.toFixed(2).replace('.', ',')}%`,
    ];

    let totalX = paddingX;
    cols.forEach((col, cIdx) => {
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(totalX, totalY, col.width, rowHeight);
      ctx.fillStyle = cIdx === 7
        ? (totalIndicador > 0.50 ? '#DC2626' : '#059669')
        : '#0F172A';
      ctx.font = 'bold 12px Inter, Arial, sans-serif';
      ctx.textAlign = col.align;
      const textX = col.align === 'right' ? totalX + col.width - 10 : totalX + 10;
      ctx.fillText(totalValues[cIdx], textX, totalY + 20);
      totalX += col.width;
    });

    // Frase dinâmica abaixo da imagem/tabela
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1E293B';
    ctx.font = '600 13px Inter, Arial, sans-serif';
    footerLines.forEach((line, lIdx) => {
      ctx.fillText(line, paddingX, totalY + rowHeight + 28 + lIdx * 20);
    });

    const dateSlug = now.toISOString().slice(0, 10);
    const cicloSlug = filtroCiclo ? `_${filtroCiclo.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `SAL_Controle_Producao_Leiturista${cicloSlug}_${dateSlug}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Exportar Orientações em PDF
  const exportOrientacoesToPDF = () => {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const now = new Date();
      const d = String(now.getDate()).padStart(2, '0');
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const y = now.getFullYear();
      const h = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const dataHoraStr = `${d}/${m}/${y} ${h}:${min}`;

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;

      // Header Banner
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, pageWidth, 25, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('SAL – Sistema de Análise de Leitura', margin, 10);

      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(`Emissão: ${dataHoraStr}`, pageWidth - margin, 10, { align: 'right' });

      doc.setTextColor(56, 189, 248); // sky-400
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('3.3. CONTROLE DE PRODUÇÃO – ORIENTAÇÕES DE BASE', margin, 18);

      let yPos = 33;

      // Section 1: Orientações de base para contabilidade e análise dos dados
      doc.setTextColor(15, 23, 42); // slate-900
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Orientações de base para contabilidade e análise dos dados:', margin, yPos);
      yPos += 6;

      doc.setFillColor(248, 250, 252); // slate-50
      doc.setDrawColor(203, 213, 225); // slate-300
      doc.roundedRect(margin, yPos, contentWidth, 38, 2, 2, 'FD');

      doc.setTextColor(3, 105, 161); // sky-700
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Para fins de contabilidade no relatório "Relação de Quantidade de Leitura", será feito o seguinte:', margin + 4, yPos + 7);

      doc.setTextColor(51, 65, 85); // slate-700
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      
      const item1 = '• A divisão/controle deste relatório se dá sempre no intervalo do Razão 09 ao 08 (dentro do ciclo estabelecido);';
      const item2 = '• São contabilizadas as quantidades de Leituras em Geral e o que é contabilizado como Impedimento (INFM);';
      const item3 = '• Tendo estes dados, é gerado o indicador de impedimentos.';

      const split1 = doc.splitTextToSize(item1, contentWidth - 8);
      doc.text(split1, margin + 4, yPos + 15);
      const split2 = doc.splitTextToSize(item2, contentWidth - 8);
      doc.text(split2, margin + 4, yPos + 22);
      const split3 = doc.splitTextToSize(item3, contentWidth - 8);
      doc.text(split3, margin + 4, yPos + 29);

      yPos += 46;

      // Section 2: Orientações de contabilização de quantidade de Leituras
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Orientações de contabilização de quantidade de Leituras:', margin, yPos);
      yPos += 6;

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, yPos, contentWidth, 75, 2, 2, 'FD');

      doc.setTextColor(16, 185, 129); // emerald-600
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Para fins de contabilidade no relatório "Relação de Pagamentos", será feito o seguinte:', margin + 4, yPos + 7);

      let cardY = yPos + 15;

      // Bullet 1: Leit. Rural
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('• Leit. Rural:', margin + 4, cardY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text('É colocada a quantidade de Leitura rural realizada pelo leiturista;', margin + 26, cardY);
      cardY += 8;

      // Bullet 2: LEITURAS A PAGAR
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text('• LEITURAS A PAGAR:', margin + 4, cardY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const p1 = 'É a soma das leituras computadas como "leitura urbana" e "leitura povoado". Porém, traz apenas a quantidade superior a 8000 e subtrai a quantidade "extra" pelos impedimentos.';
      const splitP1 = doc.splitTextToSize(p1, contentWidth - 8);
      doc.text(splitP1, margin + 4, cardY + 5);
      
      doc.setFont('helvetica', 'bolditalic');
      doc.setTextColor(30, 41, 59);
      const ex1 = 'Exemplo: a Matrícula 5ZP teve 9000 leituras computadas e 10 impedimentos, então nesta parte mostrará 990 (pois é a subtração por 8000 e dos 10 impedimentos realizados);';
      const splitEx = doc.splitTextToSize(ex1, contentWidth - 8);
      doc.text(splitEx, margin + 4, cardY + 16);
      cardY += 28;

      // Bullet 3: PREMIAÇÃO
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text('• PREMIAÇÃO:', margin + 4, cardY);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const p2 = 'É se o colaborador estará apto a receber a premiação de R$ 100,00. O critério é o seguinte: o Indicador deve estar abaixo de 0,50%. Caso estiver acima, não recebe a premiação.';
      const splitP2 = doc.splitTextToSize(p2, contentWidth - 8);
      doc.text(splitP2, margin + 4, cardY + 5);

      // Footer
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, 280, pageWidth - margin, 280);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('SAL – Sistema de Análise de Leitura • Documento Informativo de Regras Operacionais', margin, 285);
      doc.text('Página 1 de 1', pageWidth - margin, 285, { align: 'right' });

      doc.save('SAL_Orientacoes_Controle_Producao.pdf');
    } catch (err) {
      console.error('Erro ao gerar PDF de orientações:', err);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in text-slate-100 print:p-0 pb-12">
      {/* Título do menu no topo */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600/20 text-cyan-400 border border-blue-500/30">
            <TrendingUp className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              3.3. Controle de Produção
            </h1>
            <p className="text-xs text-slate-400">
              Desempenho de leitura por ciclo, apuração de metas e controle de pagamentos
            </p>
          </div>
        </div>
      </div>

      {/* FILTROS NO TOPO: Ano, Ciclo, Matrícula */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl print:hidden">
        <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span>Selecione Filtros:</span>
        </div>

        <form onSubmit={handleGerar} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Ano */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Ano
              </label>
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

            {/* Ciclo */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Ciclo
              </label>
              <select
                value={filtroCiclo}
                onChange={(e) => setFiltroCiclo(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todos os Ciclos</option>
                {opcoesCiclos.map((ciclo) => (
                  <option key={ciclo} value={ciclo}>
                    {ciclo}
                  </option>
                ))}
              </select>
            </div>

            {/* Matrícula */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Matrícula
              </label>
              <select
                value={filtroMatr}
                onChange={(e) => setFiltroMatr(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0b0f19] border border-slate-700 rounded-xl text-xs text-slate-200 font-semibold focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Todas as Matrículas ({opcoesMatriculas.length})</option>
                {opcoesMatriculas.map((matr) => (
                  <option key={matr} value={matr}>
                    {matr}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
          {/* CARDS DE RESUMO: Leit. Urbano, Leit. Povoado, Leit. Rural, Impedimentos, INDICADOR (%) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Leit. Urbano</span>
                <div className="p-2 bg-blue-500/10 border border-blue-500/20 rounded-xl text-cyan-400">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                {cardsResumo.urb.toLocaleString('pt-BR')}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Perímetro urbano</p>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Leit. Povoado</span>
                <div className="p-2 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-400">
                  <Home className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                {cardsResumo.pov.toLocaleString('pt-BR')}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Povoados/distritos</p>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Leit. Rural</span>
                <div className="p-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400">
                  <Trees className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-white font-mono tabular-nums">
                {cardsResumo.rur.toLocaleString('pt-BR')}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Setor rural</p>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Impedimentos</span>
                <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400">
                  <Ban className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-red-400 font-mono tabular-nums">
                {cardsResumo.imp.toLocaleString('pt-BR')}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Total não-realizadas</p>
            </div>

            <div className="bg-[#111827] border border-slate-800 rounded-2xl p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">INDICADOR</span>
                <div className={`p-2 rounded-xl border ${
                  cardsResumo.indicador > 0.50
                    ? 'bg-red-500/15 border-red-500/30 text-red-400'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                }`}>
                  <Percent className="w-4 h-4" />
                </div>
              </div>
              <div className={`text-2xl font-black font-mono tabular-nums ${
                cardsResumo.indicador > 0.50 ? 'text-red-400' : 'text-emerald-400'
              }`}>
                {cardsResumo.indicador.toFixed(2).replace('.', ',')}%
              </div>
              <p className="text-[10px] text-slate-400 mt-1">Taxa percentual</p>
            </div>
          </div>

          {/* GRÁFICO: Quantidade de impedimentos por Matrícula */}
          {/* Tooltip: Leit. Urbano, Leit. Povoado, Leit. Rural, Impedimentos, INDICADOR */}
          <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-cyan-400" />
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Quantidade de Impedimentos por Matrícula
                  </h3>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Passe o cursor sobre cada barra para visualizar detalhamento completo dos tipos de leitura e indicador
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 bg-blue-500/10 border border-blue-500/20 text-cyan-400 rounded-lg font-mono font-semibold self-start sm:self-auto">
                {chartDataMatricula.length} matrículas exibidas
              </span>
            </div>

            <div className="h-80 w-full">
              {loading && records.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center space-y-3">
                  <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
                  <span className="text-xs text-slate-400 font-mono">Carregando dados da produção...</span>
                </div>
              ) : chartDataMatricula.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartDataMatricula}
                    margin={{ top: 25, right: 30, left: 10, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                    <XAxis
                      dataKey="name"
                      stroke="#6b7280"
                      tickLine={false}
                      tick={{ fill: '#9ca3af', fontSize: 11, fontWeight: '600' }}
                      dy={10}
                    />
                    <YAxis
                      stroke="#6b7280"
                      tickLine={false}
                      tick={{ fill: '#9ca3af', fontSize: 11 }}
                    />
                    <RechartsTooltip
                      cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-[#0b0f19] border border-slate-700 p-4 rounded-xl shadow-2xl text-xs space-y-2.5 min-w-[260px]">
                              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                                <span className="font-bold text-white text-sm">Matrícula: {data.matr}</span>
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold font-mono ${
                                  data.indicador > 0.50 ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'
                                }`}>
                                  {data.indicador.toFixed(2).replace('.', ',')}%
                                </span>
                              </div>

                              <div className="space-y-1.5 font-mono text-[11px]">
                                <div className="flex justify-between text-slate-300">
                                  <span>Leit. Urbano:</span>
                                  <strong className="text-white">{data.leit_urb.toLocaleString('pt-BR')}</strong>
                                </div>
                                <div className="flex justify-between text-slate-300">
                                  <span>Leit. Povoado:</span>
                                  <strong className="text-white">{data.leit_povoado.toLocaleString('pt-BR')}</strong>
                                </div>
                                <div className="flex justify-between text-slate-300">
                                  <span>Leit. Rural:</span>
                                  <strong className="text-white">{data.leit_rural.toLocaleString('pt-BR')}</strong>
                                </div>
                                <div className="flex justify-between border-t border-slate-800/80 pt-1 text-red-400 font-bold">
                                  <span>Impedimentos:</span>
                                  <span>{data.impedimentos.toLocaleString('pt-BR')}</span>
                                </div>
                                <div className="flex justify-between text-cyan-400 font-bold">
                                  <span>Total Leituras:</span>
                                  <span>{data.total.toLocaleString('pt-BR')}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="impedimentos"
                      fill="#ef4444"
                      radius={[6, 6, 0, 0]}
                      barSize={36}
                    >
                      {chartDataMatricula.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.indicador > 0.50 ? '#ef4444' : '#0284c7'}
                        />
                      ))}
                      <LabelList
                        dataKey="impedimentos"
                        position="top"
                        style={{ fill: '#9ca3af', fontSize: 10, fontWeight: '700' }}
                        offset={8}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                  Nenhum dado encontrado para os filtros selecionados.
                </div>
              )}
            </div>
          </div>

          {/* TABELAS: COM ABAS "Relação de quantidade de Leitura" e "Relação de Pagamentos" */}
          <div className="bg-[#111827] border border-slate-800 rounded-2xl shadow-xl overflow-hidden print:border print:border-slate-300 print:bg-white print:text-black">
            <div className="p-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0d1322] print:hidden">
              {/* Abas */}
              <div className="flex flex-wrap items-center gap-2 bg-[#080c14] p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('quantidade')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'quantidade'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Relação de quantidade de Leitura ({groupedData.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('pagamentos')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'pagamentos'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  Relação de Pagamentos ({groupedData.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('orientacoes')}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'orientacoes'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Orientações
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTab === 'orientacoes' ? (
                  <>
                    <button
                      onClick={exportToExcel}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 hover:bg-emerald-600/30 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Excel
                    </button>
                    <button
                      onClick={exportOrientacoesToPDF}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 text-red-400 border border-red-600/30 hover:bg-red-600/30 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-sm"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Exportar PDF
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={exportControleProducaoExcel}
                      disabled={filteredRecords.length === 0}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 hover:bg-emerald-600/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-semibold transition-all cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Exportar Dados completos
                    </button>
                    <button
                      type="button"
                      onClick={exportToExcel}
                      disabled={groupedData.length === 0}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/20 text-emerald-400 border border-emerald-600/30 hover:bg-emerald-600/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-semibold transition-all cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Exportar Dados de pagamento
                    </button>
                    <button
                      type="button"
                      onClick={exportToJPEG}
                      disabled={filteredRecords.length === 0}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600/20 text-amber-300 border border-amber-500/40 hover:bg-amber-600/30 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-semibold transition-all cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      JPEG
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* TABELA 1: Relação de quantidade de Leitura */}
            {activeTab === 'quantidade' && (
              <>
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0b0f19] text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-3.5 whitespace-nowrap">ANO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">CICLO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">MATR</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">LEIT. URB</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">LEIT. POVOADO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">LEIT. RURAL</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">LEIT. TOTAL</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">IMPEDIMENTOS</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">INDICADOR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                      {paginatedQtd.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3.5 text-slate-300">{row.ano}</td>
                          <td className="py-2.5 px-3.5 text-cyan-300 font-bold">{row.ciclo}</td>
                          <td className="py-2.5 px-3.5 text-white font-bold">{row.matr}</td>
                          <td className="py-2.5 px-3.5 text-right text-slate-300">{row.leit_urb.toLocaleString('pt-BR')}</td>
                          <td className="py-2.5 px-3.5 text-right text-slate-300">{row.leit_povoado.toLocaleString('pt-BR')}</td>
                          <td className="py-2.5 px-3.5 text-right text-slate-300">{row.leit_rural.toLocaleString('pt-BR')}</td>
                          <td className="py-2.5 px-3.5 text-right text-white font-bold">{row.leit_total.toLocaleString('pt-BR')}</td>
                          <td className="py-2.5 px-3.5 text-right font-bold text-red-400">{row.impedimentos.toLocaleString('pt-BR')}</td>
                          <td
                            className={`py-2.5 px-3.5 text-right font-bold ${
                              row.indicador > 0.50 ? 'text-red-400 font-black' : 'text-emerald-400'
                            }`}
                          >
                            {row.indicador.toFixed(2).replace('.', ',')}%
                          </td>
                        </tr>
                      ))}
                      {paginatedQtd.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500 font-sans">
                            Nenhum registro encontrado para os filtros selecionados.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Paginação */}
                <div className="p-4 bg-[#0b0f19] border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 print:hidden">
                  <span>
                    Página <strong className="text-white">{pageQtd}</strong> de <strong className="text-white">{totalPagesQtd}</strong> (Total: {groupedData.length} registros)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={pageQtd <= 1}
                      onClick={() => setPageQtd((p) => p - 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={pageQtd >= totalPagesQtd}
                      onClick={() => setPageQtd((p) => p + 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* TABELA 2: Relação de Pagamentos */}
            {activeTab === 'pagamentos' && (
              <>
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#0b0f19] text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-3.5 whitespace-nowrap">ANO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">CICLO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap">MATR</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">Leit. Rural</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">LEITURAS A PAGAR</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-center">PREMIAÇÃO</th>
                        <th className="py-3 px-3.5 whitespace-nowrap text-right">VALOR TOTAL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                      {paginatedPag.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3.5 text-slate-300">{row.ano}</td>
                          <td className="py-2.5 px-3.5 text-cyan-300 font-bold">{row.ciclo}</td>
                          <td className="py-2.5 px-3.5 text-white font-bold">{row.matr}</td>
                          <td className="py-2.5 px-3.5 text-right text-slate-300">{row.leit_rural.toLocaleString('pt-BR')}</td>
                          <td className="py-2.5 px-3.5 text-right text-cyan-400 font-bold">
                            {row.leiturasAPagar.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                              row.premiacao === 'R$ 100,00'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}>
                              {row.premiacao}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-black text-white text-sm">
                            {row.valorTotal}
                          </td>
                        </tr>
                      ))}
                      {paginatedPag.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500 font-sans">
                            Nenhum registro encontrado para os filtros selecionados.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Paginação */}
                <div className="p-4 bg-[#0b0f19] border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 print:hidden">
                  <span>
                    Página <strong className="text-white">{pagePag}</strong> de <strong className="text-white">{totalPagesPag}</strong> (Total: {groupedData.length} registros)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={pagePag <= 1}
                      onClick={() => setPagePag((p) => p - 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      disabled={pagePag >= totalPagesPag}
                      onClick={() => setPagePag((p) => p + 1)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* ABA 3: Orientações */}
            {activeTab === 'orientacoes' && (
              <div className="p-6 md:p-8 space-y-8 bg-[#0d1322]">
                {/* Banner de Apresentação */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
                  <div className="flex items-start gap-3.5">
                    <div className="p-3 bg-blue-600/15 border border-blue-500/30 rounded-2xl text-cyan-400 shrink-0">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-950/80 text-cyan-400 border border-cyan-800/50 mb-1">
                        <Sparkles className="w-3 h-3" />
                        Diretrizes Operacionais & Critérios de Pagamento
                      </div>
                      <h2 className="text-lg md:text-xl font-bold text-white tracking-tight">
                        Orientações de Base para Contabilidade e Análise dos Dados
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Normas oficiais para apuração de quantidades, indicadores de campo e cálculo de remuneração.
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={exportOrientacoesToPDF}
                    className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-bold transition-all shadow-lg shadow-red-600/20 cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    Exportar PDF
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* BLOCO 1: Relatório de Quantidade de Leitura */}
                  <div className="bg-[#111827] border border-blue-900/40 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-600/5 rounded-full blur-2xl pointer-events-none" />
                    
                    <div className="space-y-4">
                      <div className="flex items-center gap-2.5 text-cyan-400 pb-2 border-b border-slate-800/80">
                        <Layers className="w-5 h-5" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                          Orientações de base para contabilidade e análise dos dados
                        </h3>
                      </div>

                      <p className="text-xs font-semibold text-slate-300">
                        Para fins de contabilidade no relatório <span className="text-cyan-400">"Relação de Quantidade de Leitura"</span>, será feito o seguinte:
                      </p>

                      <ul className="space-y-3 text-xs text-slate-300">
                        <li className="flex items-start gap-3 bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80">
                          <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                          <div className="leading-relaxed">
                            A divisão/controle deste relatório se dá sempre no intervalo do <strong className="text-white font-mono">Razão 09 ao 08</strong> (dentro do ciclo estabelecido);
                          </div>
                        </li>

                        <li className="flex items-start gap-3 bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80">
                          <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                          <div className="leading-relaxed">
                            São contabilizadas as quantidades de <strong className="text-white">Leituras em Geral</strong> e o que é contabilizado como <strong className="text-red-400 font-mono">Impedimento (INFM)</strong>;
                          </div>
                        </li>

                        <li className="flex items-start gap-3 bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80">
                          <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1.5 shrink-0" />
                          <div className="leading-relaxed">
                            Tendo estes dados, é gerado o <strong className="text-amber-400">indicador de impedimentos</strong>.
                          </div>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* BLOCO 2: Relatório de Pagamentos */}
                  <div className="bg-[#111827] border border-emerald-900/40 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-600/5 rounded-full blur-2xl pointer-events-none" />

                    <div className="space-y-4">
                      <div className="flex items-center gap-2.5 text-emerald-400 pb-2 border-b border-slate-800/80">
                        <DollarSign className="w-5 h-5" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                          Orientações de contabilização de quantidade de Leituras
                        </h3>
                      </div>

                      <p className="text-xs font-semibold text-slate-300">
                        Para fins de contabilidade no relatório <span className="text-emerald-400">"Relação de Pagamentos"</span>, será feito o seguinte:
                      </p>

                      <div className="space-y-3 text-xs text-slate-300">
                        {/* Leit. Rural */}
                        <div className="bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80 space-y-1">
                          <div className="flex items-center gap-2 text-white font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                            <span>• Leit. Rural:</span>
                          </div>
                          <p className="text-slate-300 pl-4 leading-relaxed">
                            É colocada a quantidade de Leitura rural realizada pelo leiturista;
                          </p>
                        </div>

                        {/* LEITURAS A PAGAR */}
                        <div className="bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80 space-y-2">
                          <div className="flex items-center gap-2 text-white font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                            <span>• LEITURAS A PAGAR:</span>
                          </div>
                          <p className="text-slate-300 pl-4 leading-relaxed">
                            É a soma das leituras computadas como <span className="text-white font-semibold">"leitura urbana"</span> e <span className="text-white font-semibold">"leitura povoado"</span>. Porém, traz apenas a quantidade superior a <span className="text-emerald-400 font-bold font-mono">8000</span> e subtrai a quantidade "extra" pelos impedimentos.
                          </p>
                          <div className="ml-4 p-2.5 rounded-lg bg-blue-950/40 border border-blue-800/40 text-[11px] text-blue-200">
                            <strong>Exemplo:</strong> a Matrícula <span className="font-mono font-bold text-white">5ZP</span> teve 9000 leituras computadas e 10 impedimentos, então nesta parte mostrará <span className="font-mono font-bold text-cyan-300">990</span> (pois é a subtração por 8000 e dos 10 impedimentos realizados);
                          </div>
                        </div>

                        {/* PREMIAÇÃO */}
                        <div className="bg-[#0b0f19] p-3.5 rounded-xl border border-slate-800/80 space-y-1">
                          <div className="flex items-center gap-2 text-white font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                            <span>• PREMIAÇÃO:</span>
                          </div>
                          <p className="text-slate-300 pl-4 leading-relaxed">
                            É se o colaborador estará apto a receber a premiação de <span className="text-emerald-400 font-bold font-mono">R$ 100,00</span>. O critério é o seguinte: o Indicador deve estar <span className="text-emerald-300 font-bold">abaixo de 0,50%</span>. Caso estiver acima, não recebe a premiação.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ControleProducao;
