import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { MONTH_ORDER } from '../types';
import {
  Timer, PlayCircle, RotateCcw, FileSpreadsheet, FileText
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { exportPdfReport } from '../utils/pdfExport';
import { parseDateParts } from './ControleHorario';

interface TempoUlRow {
  mesAno: string;
  ano: number;
  mes: string;
  razao: string;
  ul: string;
  matr: string;
  quantidadeLeituras: number;
  dataInicio: string;
  dataInicioTs: number | null;
  dataTermino: string;
  dataTerminoTs: number | null;
  horaInicio: string;
  horaInicioMin: number | null;
  horaTermino: string;
  horaTerminoMin: number | null;
  tempoGasto: string;
  observacao: string;
}

interface TempoTotalSummary {
  label: string;
  razao: string;
  ul: string;
  matr: string;
  totalLeituras: number;
  minDateStr: string;
  maxDateStr: string;
  minHoraStr: string;
  maxHoraStr: string;
  tempoGastoStr: string;
  observacao: string;
}

function formatMesAno(mes: string, ano: number): string {
  const mesClean = String(mes || '').trim();
  const mesNum = MONTH_ORDER[mesClean.toUpperCase()];
  const mm = mesNum
    ? String(mesNum).padStart(2, '0')
    : (/^\d{1,2}$/.test(mesClean) ? mesClean.padStart(2, '0') : mesClean);
  const aaaa = ano ? String(ano).trim() : '';
  return mm && aaaa ? `${mm}/${aaaa}` : (mm || aaaa || '—');
}

function formatDateBR(parts: { day: number; month: number; year: number }): string {
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

function parseTimeToMinutes(timeStr: string): number | null {
  if (!timeStr) return null;
  const clean = timeStr.trim().replace(/[hH]$/, '');
  if (!clean) return null;
  const parts = clean.split(/[:hH]/).filter((p) => p !== '');
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 47 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

function formatMinutesToHHMMh(minutes: number | null): string {
  if (minutes === null || minutes < 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}h`;
}

function computeMatriculaSummary(rows: TempoUlRow[], matr: string, razaoOverride?: string): TempoTotalSummary {
  const totalLeituras = rows.reduce((acc, r) => acc + r.quantidadeLeituras, 0);

  let minDateTs: number | null = null;
  let minDateStr = '—';
  let maxDateTs: number | null = null;
  let maxDateStr = '—';
  let minTimeMin: number | null = null;
  let maxTimeMin: number | null = null;

  const razaoSet = new Set<string>();
  rows.forEach((r) => {
    if (r.razao) razaoSet.add(r.razao);
    if (r.dataInicioTs !== null && (minDateTs === null || r.dataInicioTs < minDateTs)) {
      minDateTs = r.dataInicioTs;
      minDateStr = r.dataInicio;
    }
    if (r.dataTerminoTs !== null && (maxDateTs === null || r.dataTerminoTs > maxDateTs)) {
      maxDateTs = r.dataTerminoTs;
      maxDateStr = r.dataTermino;
    }
    if (r.horaInicioMin !== null && (minTimeMin === null || r.horaInicioMin < minTimeMin)) {
      minTimeMin = r.horaInicioMin;
    }
    if (r.horaTerminoMin !== null && (maxTimeMin === null || r.horaTerminoMin > maxTimeMin)) {
      maxTimeMin = r.horaTerminoMin;
    }
  });

  const diffMin =
    minTimeMin !== null && maxTimeMin !== null
      ? Math.max(0, maxTimeMin - minTimeMin)
      : null;

  const razaoVal =
    razaoOverride ??
    Array.from(razaoSet)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .join(', ');

  return {
    label: 'TEMPO TOTAL',
    razao: razaoVal || '—',
    ul: '',
    matr,
    totalLeituras,
    minDateStr,
    maxDateStr,
    minHoraStr: formatMinutesToHHMMh(minTimeMin),
    maxHoraStr: formatMinutesToHHMMh(maxTimeMin),
    tempoGastoStr: formatMinutesToHHMMh(diffMin),
    observacao: 'Soma dos tempos por UL; não equivale necessariamente à jornada diária.',
  };
}

export const ControleTempoUl: React.FC = () => {
  const { records, opcoesAnos, opcoesMeses, opcoesRazoes, opcoesMatriculas } = useData();

  const [filtroAno, setFiltroAno] = useState<string>('');
  const [filtroMes, setFiltroMes] = useState<string>('');
  const [filtroRz, setFiltroRz] = useState<string>('');
  const [filtroUl, setFiltroUl] = useState<string>('');
  const [filtroMatr, setFiltroMatr] = useState<string>('');

  const [hasGenerated, setHasGenerated] = useState<boolean>(false);

  // Opções dinâmicas de UL usando exatamente a coluna UL da tabela BaseLeitura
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

  const handleGerar = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setHasGenerated(true);
  };

  const handleNovaPesquisa = () => {
    setFiltroAno('');
    setFiltroMes('');
    setFiltroRz('');
    setFiltroUl('');
    setFiltroMatr('');
    setHasGenerated(false);
  };

  // Agrupamento por MÊS/ANO, RAZÃO, UNIDADE DE LEITURA (coluna RZ_UL_LV) e MATRÍCULA (coluna MATR)
  const relatorioRows = useMemo((): TempoUlRow[] => {
    if (!hasGenerated) return [];

    const map = new Map<string, {
      ano: number;
      mes: string;
      razao: string;
      ul: string;
      matr: string;
      count: number;
      minDateTs: number | null;
      minDateStr: string;
      maxDateTs: number | null;
      maxDateStr: string;
      minTimeMin: number | null;
      maxTimeMin: number | null;
    }>();

    records.forEach((r) => {
      if (filtroAno && String(r.Ano) !== filtroAno) return;
      if (filtroMes && String(r.Mes).trim().toUpperCase() !== filtroMes.trim().toUpperCase()) return;
      const rzPad = String(r.rz || '01').padStart(2, '0');
      if (filtroRz && rzPad !== filtroRz.padStart(2, '0')) return;
      const ulFilterStr = r.ul !== undefined && r.ul !== null ? String(r.ul).trim() : '';
      if (filtroUl && ulFilterStr !== filtroUl.trim()) return;
      const matrStr = String(r.matr || '').trim();
      if (filtroMatr && matrStr !== filtroMatr.trim()) return;

      const unidadeLeituraStr =
        r.rz_ul_lv !== undefined && r.rz_ul_lv !== null && Number(r.rz_ul_lv) !== 0
          ? String(r.rz_ul_lv).trim()
          : '';

      const mesUpper = String(r.Mes || '').trim().toUpperCase();
      const matrKey = matrStr || 'SEM_MATR';
      const key = `${r.Ano}|||${mesUpper}|||${rzPad}|||${unidadeLeituraStr}|||${matrKey}`;

      if (!map.has(key)) {
        map.set(key, {
          ano: r.Ano,
          mes: r.Mes,
          razao: rzPad,
          ul: unidadeLeituraStr || '—',
          matr: matrKey,
          count: 0,
          minDateTs: null,
          minDateStr: '—',
          maxDateTs: null,
          maxDateStr: '—',
          minTimeMin: null,
          maxTimeMin: null,
        });
      }

      const item = map.get(key)!;
      item.count += 1;

      const dParts = parseDateParts(String(r.data_original || ''));
      if (dParts) {
        const ts = Date.UTC(dParts.year, dParts.month - 1, dParts.day);
        const formatted = formatDateBR(dParts);
        if (item.minDateTs === null || ts < item.minDateTs) {
          item.minDateTs = ts;
          item.minDateStr = formatted;
        }
        if (item.maxDateTs === null || ts > item.maxDateTs) {
          item.maxDateTs = ts;
          item.maxDateStr = formatted;
        }
      }

      const tMin = parseTimeToMinutes(String(r.hora_original || ''));
      if (tMin !== null) {
        if (item.minTimeMin === null || tMin < item.minTimeMin) {
          item.minTimeMin = tMin;
        }
        if (item.maxTimeMin === null || tMin > item.maxTimeMin) {
          item.maxTimeMin = tMin;
        }
      }
    });

    const result: TempoUlRow[] = [];
    map.forEach((item) => {
      const tempoGastoMin =
        item.minTimeMin !== null && item.maxTimeMin !== null
          ? Math.max(0, item.maxTimeMin - item.minTimeMin)
          : null;

      const observacao =
        item.minDateTs !== null &&
        item.maxDateTs !== null &&
        item.minDateStr !== item.maxDateStr
          ? 'Rota executada em mais de uma data; tempos conforme comparativo.'
          : '';

      result.push({
        mesAno: formatMesAno(item.mes, item.ano),
        ano: item.ano,
        mes: item.mes,
        razao: item.razao,
        ul: item.ul,
        matr: filtroMatr ? filtroMatr.trim() : item.matr,
        quantidadeLeituras: item.count,
        dataInicio: item.minDateStr,
        dataInicioTs: item.minDateTs,
        dataTermino: item.maxDateStr,
        dataTerminoTs: item.maxDateTs,
        horaInicio: formatMinutesToHHMMh(item.minTimeMin),
        horaInicioMin: item.minTimeMin,
        horaTermino: formatMinutesToHHMMh(item.maxTimeMin),
        horaTerminoMin: item.maxTimeMin,
        tempoGasto: formatMinutesToHHMMh(tempoGastoMin),
        observacao,
      });
    });

    // Ordenado por matrícula, razão e UNIDADE DE LEITURA (UL) em ordem crescente
    return result.sort((a, b) => {
      const cmpMatr = a.matr.localeCompare(b.matr, undefined, { numeric: true });
      if (cmpMatr !== 0) return cmpMatr;
      const cmpRz = a.razao.localeCompare(b.razao, undefined, { numeric: true });
      if (cmpRz !== 0) return cmpRz;
      const cmpUl = a.ul.localeCompare(b.ul, undefined, { numeric: true });
      if (cmpUl !== 0) return cmpUl;
      if (a.ano !== b.ano) return a.ano - b.ano;
      return (MONTH_ORDER[a.mes.toUpperCase()] || 0) - (MONTH_ORDER[b.mes.toUpperCase()] || 0);
    });
  }, [records, hasGenerated, filtroAno, filtroMes, filtroRz, filtroUl, filtroMatr]);

  // Grupos por matrícula para exibir linha TEMPO TOTAL ao final de cada matrícula na tabela do sistema
  const matriculaGroups = useMemo(() => {
    const groups: Array<{
      matr: string;
      rows: TempoUlRow[];
      summary: TempoTotalSummary;
    }> = [];

    const byMatr = new Map<string, TempoUlRow[]>();
    relatorioRows.forEach((row) => {
      if (!byMatr.has(row.matr)) {
        byMatr.set(row.matr, []);
      }
      byMatr.get(row.matr)!.push(row);
    });

    const sortedMatrs = Array.from(byMatr.keys()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );

    sortedMatrs.forEach((matr) => {
      const rows = byMatr.get(matr)!;
      groups.push({
        matr,
        rows,
        summary: computeMatriculaSummary(rows, matr),
      });
    });

    return groups;
  }, [relatorioRows]);

  const resumoFiltrosTexto = useMemo(() => {
    const anoTxt = filtroAno ? `Ano: ${filtroAno}` : 'Ano: Todos';
    const mesTxt = filtroMes ? `Mês: ${filtroMes}` : 'Mês: Todos';
    const rzTxt = filtroRz ? `Razão: ${filtroRz}` : 'Razão: Todas';
    const ulTxt = filtroUl ? `UL: ${filtroUl}` : 'UL: Todas';
    const matrTxt = filtroMatr ? `Matrícula: ${filtroMatr}` : 'Matrícula: Todas';
    return `Parâmetros: ${anoTxt} | ${mesTxt} | ${rzTxt} | ${ulTxt} | ${matrTxt} • Total de registros: ${relatorioRows.length}`;
  }, [filtroAno, filtroMes, filtroRz, filtroUl, filtroMatr, relatorioRows]);

  // Exportar em Excel (ExcelJS com guias por Razão, cores intercaladas Laranja/Azul, TEMPO TOTAL por matrícula em negrito verde, + guias "Qtd Por UL" e "Qtd Por Razão")
  const exportToExcel = async () => {
    if (relatorioRows.length === 0) return;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'SAL - Sistema de Análise de Leitura';
    wb.created = new Date();

    const headers = [
      'MÊS/ANO',
      'RAZÃO',
      'UNIDADE DE LEITURA',
      'MATRÍCULA',
      'QUANTIDADE DE LEITURA',
      'DATA DE INÍCIO',
      'DATA DE TÉRMINO',
      'HORA DE INÍCIO',
      'HORA DE TÉRMINO',
      'TEMPO GASTO',
      'OBSERVAÇÃO',
    ];

    const byRazao = new Map<string, TempoUlRow[]>();
    relatorioRows.forEach((row) => {
      if (!byRazao.has(row.razao)) {
        byRazao.set(row.razao, []);
      }
      byRazao.get(row.razao)!.push(row);
    });

    const sortedRazoes = Array.from(byRazao.keys()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );

    const usedSheetNames = new Set<string>();
    const mesLabel = filtroMes || 'Todos';
    const anoLabel = filtroAno || 'Todos';

    const thinBorder: Partial<ExcelJS.Borders> = {
      top: { style: 'thin', color: { argb: 'FF9FB0C3' } },
      left: { style: 'thin', color: { argb: 'FF9FB0C3' } },
      bottom: { style: 'thin', color: { argb: 'FF9FB0C3' } },
      right: { style: 'thin', color: { argb: 'FF9FB0C3' } },
    };

    const totalGreenFill: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF92D050' },
    };

    const hasMultipleRazoes = sortedRazoes.length > 1;

    sortedRazoes.forEach((razao, rzIdx) => {
      const rowsRazao = [...byRazao.get(razao)!].sort((a, b) => {
        const cmpMatr = a.matr.localeCompare(b.matr, undefined, { numeric: true });
        if (cmpMatr !== 0) return cmpMatr;
        const cmpUl = a.ul.localeCompare(b.ul, undefined, { numeric: true });
        if (cmpUl !== 0) return cmpUl;
        if (a.ano !== b.ano) return a.ano - b.ano;
        return (MONTH_ORDER[a.mes.toUpperCase()] || 0) - (MONTH_ORDER[b.mes.toUpperCase()] || 0);
      });

      let baseName = razao.replace(/[:\\/?*\[\]]/g, '_').trim() || 'RAZAO';
      baseName = baseName.slice(0, 31);
      let sheetName = baseName;
      let suffix = 2;
      while (usedSheetNames.has(sheetName.toLowerCase())) {
        const suffixStr = `_${suffix}`;
        sheetName = `${baseName.slice(0, 31 - suffixStr.length)}${suffixStr}`;
        suffix += 1;
      }
      usedSheetNames.add(sheetName.toLowerCase());

      // Quando houver mais de uma guia de Razão, intercalar cor Laranja e Azul
      const isOrangeSheet = hasMultipleRazoes && rzIdx % 2 === 0;
      const isBlueSheet = hasMultipleRazoes && rzIdx % 2 === 1;

      const ws = wb.addWorksheet(
        sheetName,
        hasMultipleRazoes
          ? {
              properties: {
                tabColor: { argb: isOrangeSheet ? 'FFED7D31' : 'FF4472C4' },
              },
            }
          : undefined
      );

      const bannerFill: ExcelJS.Fill | undefined = isOrangeSheet
        ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCE4D6' } }
        : isBlueSheet
        ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } }
        : undefined;

      const headerFill: ExcelJS.Fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: {
          argb: isOrangeSheet ? 'FFED7D31' : isBlueSheet ? 'FF4472C4' : 'FF1E3A8A',
        },
      };

      const dataRowFill: ExcelJS.Fill | undefined = isOrangeSheet
        ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2E8' } }
        : isBlueSheet
        ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2FA' } }
        : undefined;

      // Linha 1, Linha 2 e Linha 3
      ws.addRow(['Análise de tempo de atividade de acordo com a Unidade de Leitura']);
      ws.addRow([`MÊS: ${mesLabel} ANO: ${anoLabel}`]);
      ws.addRow(headers);

      // Congelar as 3 primeiras linhas
      ws.views = [{ state: 'frozen', ySplit: 3 }];

      // Agrupar por matrícula dentro da Razão e inserir TEMPO TOTAL no final de cada matrícula
      const byMatrRazao = new Map<string, TempoUlRow[]>();
      rowsRazao.forEach((r) => {
        if (!byMatrRazao.has(r.matr)) {
          byMatrRazao.set(r.matr, []);
        }
        byMatrRazao.get(r.matr)!.push(r);
      });

      const sortedMatrs = Array.from(byMatrRazao.keys()).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true })
      );

      const totalRowIndices = new Set<number>();

      sortedMatrs.forEach((matr) => {
        const mRows = byMatrRazao.get(matr)!;
        mRows.forEach((r) => {
          ws.addRow([
            r.mesAno,
            r.razao,
            r.ul,
            r.matr,
            r.quantidadeLeituras,
            r.dataInicio,
            r.dataTermino,
            r.horaInicio,
            r.horaTermino,
            r.tempoGasto,
            r.observacao,
          ]);
        });

        const summary = computeMatriculaSummary(mRows, matr, razao);
        const totalRow = ws.addRow([
          summary.label,
          summary.razao,
          summary.ul,
          summary.matr,
          summary.totalLeituras,
          summary.minDateStr,
          summary.maxDateStr,
          summary.minHoraStr,
          summary.maxHoraStr,
          summary.tempoGastoStr,
          summary.observacao,
        ]);
        totalRowIndices.add(totalRow.number);
      });

      const colWidths = [16, 10, 22, 16, 24, 16, 17, 16, 17, 15, 58];
      ws.columns = colWidths.map((width) => ({ width }));

      const lastRowIdx = ws.rowCount;
      const colCount = headers.length;

      for (let rIdx = 1; rIdx <= lastRowIdx; rIdx++) {
        const row = ws.getRow(rIdx);
        const isHeader = rIdx === 3;
        const isTotal = totalRowIndices.has(rIdx);

        for (let cIdx = 1; cIdx <= colCount; cIdx++) {
          const cell = row.getCell(cIdx);
          cell.border = thinBorder;

          if (rIdx === 1) {
            cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
            if (bannerFill) cell.fill = bannerFill;
          } else if (rIdx === 2) {
            cell.font = { bold: true, size: 10, color: { argb: 'FF334155' } };
            if (bannerFill) cell.fill = bannerFill;
          } else if (isHeader) {
            cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            cell.fill = headerFill;
          } else if (isTotal) {
            cell.font = { bold: true, color: { argb: 'FF000000' } };
            cell.fill = totalGreenFill;
          } else {
            cell.font = { color: { argb: 'FF1E293B' } };
            if (dataRowFill) cell.fill = dataRowFill;
          }
        }

        if ((rIdx === 1 || rIdx === 2) && colCount > 1) {
          ws.mergeCells(rIdx, 1, rIdx, colCount);
        }
      }
    });

    // ==================================================
    // 5) NOVA GUIA: "Qtd Por UL"
    // ==================================================
    const ulAggMap = new Map<string, { mesAno: string; ul: string; quantidade: number }>();
    relatorioRows.forEach((r) => {
      const k = `${r.mesAno}|||${r.ul}`;
      if (!ulAggMap.has(k)) {
        ulAggMap.set(k, { mesAno: r.mesAno, ul: r.ul, quantidade: 0 });
      }
      ulAggMap.get(k)!.quantidade += r.quantidadeLeituras;
    });

    const qtdPorUlRows = Array.from(ulAggMap.values()).sort((a, b) => {
      const cmpUl = a.ul.localeCompare(b.ul, undefined, { numeric: true });
      if (cmpUl !== 0) return cmpUl;
      return a.mesAno.localeCompare(b.mesAno, undefined, { numeric: true });
    });

    const totalQtdUl = qtdPorUlRows.reduce((acc, r) => acc + r.quantidade, 0);

    let ulSheetName = 'Qtd Por UL';
    let ulSuffix = 2;
    while (usedSheetNames.has(ulSheetName.toLowerCase())) {
      ulSheetName = `Qtd Por UL_${ulSuffix}`;
      ulSuffix += 1;
    }
    usedSheetNames.add(ulSheetName.toLowerCase());

    const wsUl = wb.addWorksheet(ulSheetName);
    wsUl.addRow(['Relação de Unidade de Leitura Analisadas']);
    wsUl.addRow(['MÊS/ANO', 'UNIDADE DE LEITURA', 'Quantidade']);
    wsUl.views = [{ state: 'frozen', ySplit: 2 }];

    qtdPorUlRows.forEach((item) => {
      wsUl.addRow([item.mesAno, item.ul, item.quantidade]);
    });

    const ulTotalRow = wsUl.addRow(['TOTAL', '', totalQtdUl]);
    wsUl.columns = [{ width: 16 }, { width: 24 }, { width: 18 }];

    for (let rIdx = 1; rIdx <= wsUl.rowCount; rIdx++) {
      const row = wsUl.getRow(rIdx);
      const isHeader = rIdx === 2;
      const isTotal = rIdx === ulTotalRow.number;

      for (let cIdx = 1; cIdx <= 3; cIdx++) {
        const cell = row.getCell(cIdx);
        cell.border = thinBorder;

        if (rIdx === 1) {
          cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
        } else if (isHeader) {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        } else if (isTotal) {
          cell.font = { bold: true, color: { argb: 'FF000000' } };
          cell.fill = totalGreenFill;
        } else {
          cell.font = { color: { argb: 'FF1E293B' } };
        }
      }

      if (rIdx === 1) {
        wsUl.mergeCells(1, 1, 1, 3);
      }
    }

    // ==================================================
    // 6) NOVA GUIA: "Qtd Por Razão"
    // ==================================================
    const rzAggMap = new Map<string, { mesAno: string; razao: string; quantidade: number }>();
    relatorioRows.forEach((r) => {
      const k = `${r.mesAno}|||${r.razao}`;
      if (!rzAggMap.has(k)) {
        rzAggMap.set(k, { mesAno: r.mesAno, razao: r.razao, quantidade: 0 });
      }
      rzAggMap.get(k)!.quantidade += r.quantidadeLeituras;
    });

    const qtdPorRzRows = Array.from(rzAggMap.values()).sort((a, b) => {
      const cmpRz = a.razao.localeCompare(b.razao, undefined, { numeric: true });
      if (cmpRz !== 0) return cmpRz;
      return a.mesAno.localeCompare(b.mesAno, undefined, { numeric: true });
    });

    const totalQtdRz = qtdPorRzRows.reduce((acc, r) => acc + r.quantidade, 0);

    let rzSheetName = 'Qtd Por Razão';
    let rzSuffix = 2;
    while (usedSheetNames.has(rzSheetName.toLowerCase())) {
      rzSheetName = `Qtd Por Razão_${rzSuffix}`;
      rzSuffix += 1;
    }
    usedSheetNames.add(rzSheetName.toLowerCase());

    const wsRz = wb.addWorksheet(rzSheetName);
    wsRz.addRow(['Relação de Razões Analisadas']);
    wsRz.addRow(['MÊS/ANO', 'RAZÃO', 'Quantidade']);
    wsRz.views = [{ state: 'frozen', ySplit: 2 }];

    qtdPorRzRows.forEach((item) => {
      wsRz.addRow([item.mesAno, item.razao, item.quantidade]);
    });

    const rzTotalRow = wsRz.addRow(['TOTAL', '', totalQtdRz]);
    wsRz.columns = [{ width: 16 }, { width: 16 }, { width: 18 }];

    for (let rIdx = 1; rIdx <= wsRz.rowCount; rIdx++) {
      const row = wsRz.getRow(rIdx);
      const isHeader = rIdx === 2;
      const isTotal = rIdx === rzTotalRow.number;

      for (let cIdx = 1; cIdx <= 3; cIdx++) {
        const cell = row.getCell(cIdx);
        cell.border = thinBorder;

        if (rIdx === 1) {
          cell.font = { bold: true, size: 12, color: { argb: 'FF0F172A' } };
        } else if (isHeader) {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        } else if (isTotal) {
          cell.font = { bold: true, color: { argb: 'FF000000' } };
          cell.fill = totalGreenFill;
        } else {
          cell.font = { color: { argb: 'FF1E293B' } };
        }
      }

      if (rIdx === 1) {
        wsRz.mergeCells(1, 1, 1, 3);
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SAL_Controle_Tempo_por_UL_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Exportar em PDF
  const exportToPDF = () => {
    if (relatorioRows.length === 0) return;

    const byRazao = new Map<string, TempoUlRow[]>();
    relatorioRows.forEach((row) => {
      if (!byRazao.has(row.razao)) {
        byRazao.set(row.razao, []);
      }
      byRazao.get(row.razao)!.push(row);
    });

    const sortedRazoes = Array.from(byRazao.keys()).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true })
    );

    const headers = [
      'MÊS/ANO',
      'RAZÃO',
      'UNIDADE DE LEITURA',
      'MATRÍCULA',
      'QUANTIDADE DE LEITURA',
      'DATA DE INÍCIO',
      'DATA DE TÉRMINO',
      'HORA DE INÍCIO',
      'HORA DE TÉRMINO',
      'TEMPO GASTO',
      'OBSERVAÇÃO',
    ];

    exportPdfReport({
      title: '4.1 Controle de Tempo por UL',
      subtitle: 'Análise de tempo de atividade de acordo com a Unidade de Leitura',
      filters: resumoFiltrosTexto,
      filename: `SAL_Controle_Tempo_por_UL_${new Date().toISOString().slice(0, 10)}`,
      orientation: 'landscape',
      tables: sortedRazoes.map((razao) => {
        const rowsRazao = byRazao.get(razao)!;
        const byMatr = new Map<string, TempoUlRow[]>();
        rowsRazao.forEach((r) => {
          if (!byMatr.has(r.matr)) byMatr.set(r.matr, []);
          byMatr.get(r.matr)!.push(r);
        });
        const sortedMatrs = Array.from(byMatr.keys()).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true })
        );

        const dataRows: (string | number)[][] = [];
        sortedMatrs.forEach((matr) => {
          const mRows = byMatr.get(matr)!;
          mRows.forEach((r) => {
            dataRows.push([
              r.mesAno,
              r.razao,
              r.ul,
              r.matr,
              r.quantidadeLeituras.toLocaleString('pt-BR'),
              r.dataInicio,
              r.dataTermino,
              r.horaInicio,
              r.horaTermino,
              r.tempoGasto,
              r.observacao,
            ]);
          });
          const summary = computeMatriculaSummary(mRows, matr, razao);
          dataRows.push([
            summary.label,
            summary.razao,
            summary.ul,
            summary.matr,
            summary.totalLeituras.toLocaleString('pt-BR'),
            summary.minDateStr,
            summary.maxDateStr,
            summary.minHoraStr,
            summary.maxHoraStr,
            summary.tempoGastoStr,
            summary.observacao,
          ]);
        });

        return {
          title: `Razão ${razao}`,
          headers,
          data: dataRows,
        };
      }),
    });
  };

  return (
    <div className="space-y-8 animate-fade-in text-slate-100 print:p-0 pb-12">
      {/* TÍTULO DO MENU NO TOPO */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-blue-600/20 text-cyan-400 border border-blue-500/30">
            <Timer className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              4.1 Controle de Tempo por UL
            </h1>
            <p className="text-xs text-slate-400">
              Acompanhamento de início, término, tempo de serviço e produtividade de acordo com Matrícula e Unidade de Leitura.
            </p>
          </div>
        </div>
      </div>

      {/* ÁREA DE FILTROS */}
      <div className="bg-[#111827] border border-slate-800 rounded-2xl p-6 shadow-xl print:hidden">
        <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 flex items-center gap-2">
          <span>Selecione Filtros:</span>
        </div>

        <form onSubmit={handleGerar} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* ANO */}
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

            {/* MÊS */}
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

            {/* RAZAO */}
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

            {/* UL (coluna UL da BaseLeitura) */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">UL</label>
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

            {/* MATRÍCULA */}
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
          </div>

          {/* Resumo Textual */}
          {hasGenerated && (
            <div className="pt-2 text-xs text-slate-300 font-mono bg-slate-900/50 p-2.5 rounded-lg border border-slate-800 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
              <span>{resumoFiltrosTexto}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={handleNovaPesquisa}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> NOVA PESQUISA
            </button>
            <button
              type="submit"
              className="px-8 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98] flex items-center gap-2 cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" /> GERAR RELATÓRIO
            </button>
          </div>
        </form>
      </div>

      {hasGenerated && (
        <div className="space-y-8 animate-fade-in">
          {/* TABELA DE RESULTADOS NO PADRÃO PLANILHA (CONFORME IMAGEM) */}
          <div className="bg-[#EEF3F8] border border-[#9FB0C3] rounded-sm shadow-xl overflow-hidden text-[#1E293B]">
            <div className="px-3 py-2 border-b border-[#9FB0C3] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#DCE4EE] print:hidden">
              <div className="text-xs font-bold text-[#1E293B] uppercase tracking-wider flex items-center gap-2">
                <Timer className="w-4 h-4 text-[#1E293B]" />
                Controle de Tempo por UL ({relatorioRows.length} unidades consolidadas)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] hover:bg-[#BBF7D0] rounded-sm text-[11px] font-semibold transition-all cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Exportar em Excel
                </button>
                <button
                  type="button"
                  onClick={exportToPDF}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FECACA] rounded-sm text-[11px] font-semibold transition-all cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Exportar em PDF
                </button>
              </div>
            </div>

            <div className="overflow-x-auto bg-white">
              <table className="w-full table-auto text-left text-[11px] border-collapse border border-[#9FB0C3] text-[#1E293B]">
                <thead className="bg-[#DCE4EE] text-[#1E293B] font-semibold">
                  <tr>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">MÊS/ANO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">RAZÃO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">UNIDADE DE LEITURA</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">MATRÍCULA</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] text-right leading-tight">QUANTIDADE DE LEITURA</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">DATA DE INÍCIO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">DATA DE TÉRMINO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">HORA DE INÍCIO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">HORA DE TÉRMINO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">TEMPO GASTO</th>
                    <th className="py-1.5 px-1.5 border border-[#9FB0C3] leading-tight">OBSERVAÇÃO</th>
                  </tr>
                </thead>
                <tbody className="font-sans tabular-nums text-[#1E293B]">
                  {matriculaGroups.map((group) => (
                    <React.Fragment key={group.matr}>
                      {group.rows.map((row, idx) => (
                        <tr
                          key={`${group.matr}-${idx}`}
                          className="odd:bg-white even:bg-[#F5F8FB] hover:bg-[#DCEBFA] transition-colors"
                        >
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.mesAno}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.razao}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.ul}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.matr}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap text-right font-normal text-[#1E293B]">
                            {row.quantidadeLeituras.toLocaleString('pt-BR')}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.dataInicio}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.dataTermino}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.horaInicio}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.horaTermino}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] whitespace-nowrap font-normal text-[#1E293B]">
                            {row.tempoGasto}
                          </td>
                          <td className="py-1 px-1.5 border border-[#B7C4D4] font-normal text-[#1E293B] min-w-[160px]">
                            {row.observacao}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#92D050] font-bold text-[#1E293B]">
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.label}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.razao}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.ul}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.matr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap text-right font-bold text-[#1E293B]">
                          {group.summary.totalLeituras.toLocaleString('pt-BR')}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.minDateStr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.maxDateStr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.minHoraStr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.maxHoraStr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] whitespace-nowrap font-bold text-[#1E293B]">
                          {group.summary.tempoGastoStr}
                        </td>
                        <td className="py-1.5 px-1.5 border border-[#7AB83E] font-bold text-[#1E293B] min-w-[160px]">
                          {group.summary.observacao}
                        </td>
                      </tr>
                    </React.Fragment>
                  ))}
                  {matriculaGroups.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-[#475569] font-sans bg-white">
                        Nenhum registro encontrado para os filtros selecionados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ControleTempoUl;
