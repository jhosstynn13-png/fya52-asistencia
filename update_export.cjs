const fs = require('fs');
const content = fs.readFileSync('src/frontend/views/AuxiliaryDashboard.tsx', 'utf8');

const regex = /const exportAllToExcel = async \(\) => \{[\s\S]*?XLSX\.writeFile\(workbook, filename\);\n\s*\};/;
const match = content.match(regex);

if (match) {
  const replacement = `const exportAllToExcel = async () => {
    if (!filteredClassrooms || filteredClassrooms.length === 0) return;

    // Load data for the whole year
    const yearInput = Number(date.substring(0, 4)) || new Date().getFullYear();
    const monthsRange = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // Mar to Dec (0-indexed)
    const monthNamesDetailed = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const dayNames = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

    const monthGroups = [];
    const allWorkingDates = [];

    monthsRange.forEach(mIdx => {
      let count = 0;
      const daysInMonth = new Date(yearInput, mIdx + 1, 0).getDate();
      for (let i = 1; i <= daysInMonth; i++) {
        const d = new Date(yearInput, mIdx, i);
        if (d.getDay() !== 0 && d.getDay() !== 6) {
          count++;
          allWorkingDates.push(\`\${yearInput}-\${String(mIdx + 1).padStart(2, '0')}-\${String(i).padStart(2, '0')}\`);
        }
      }
      if (count > 0) {
        monthGroups.push({ label: monthNamesDetailed[mIdx], count });
      }
    });

    const currentRangeMap = await loadRangeAttendance(allWorkingDates);

    const workbook = XLSX.utils.book_new();

    const applyStandardStyles = (worksheet, numCols, lastDataRow, datesCount) => {
      const range = XLSX.utils.decode_range(worksheet['!ref'] || "A1");
      for (let R = range.s.r; R <= range.e.r; R++) {
        for (let C = range.s.c; C <= range.e.c; C++) {
          const cellAddr = XLSX.utils.encode_cell({ r: R, c: C });
          if (!worksheet[cellAddr]) worksheet[cellAddr] = { v: "" };
          const cell = worksheet[cellAddr];
          cell.s = {
            border: {
              top: { style: "thin", color: { rgb: "BFBFBF" } },
              bottom: { style: "thin", color: { rgb: "BFBFBF" } },
              left: { style: "thin", color: { rgb: "BFBFBF" } },
              right: { style: "thin", color: { rgb: "BFBFBF" } }
            },
            alignment: { vertical: "center", horizontal: "center", wrapText: true }
          };

          if (R === 0) {
            cell.s.font = { bold: true, sz: 14, name: "Calibri" };
            if (C === 0) cell.s.font.color = { rgb: "FF0000" };
            if (C === 1) { cell.s.font.sz = 16; cell.s.fill = { fgColor: { rgb: "FFFFFF" } }; }
            if (C === numCols - 1) cell.s.font.color = { rgb: "FFAA00" };
          }
          if (R >= 1 && R <= 3) {
            cell.s.font = { bold: true, sz: 12 };
            if (C === 1) cell.s.alignment.horizontal = "center";
          }
          if (R === 4) { 
            cell.s.font = { bold: true, sz: 12, color: { rgb: "366092" } };
            cell.s.fill = { fgColor: { rgb: "F8F9FA" } };
          }
          if (R === 5) { 
            cell.s.font = { bold: true, sz: 10 };
            cell.s.fill = { fgColor: { rgb: "F2F2F2" } };
          }
          if (R === 6) { 
            cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
            cell.s.fill = { fgColor: { rgb: "366092" } };
            if (C >= numCols - 6) {
              const colors = ["FFF2CC", "F4CCCC", "EAD1DC", "DDEBF7", "FCE5CD", "FFFFFF"];
              cell.s.fill = { fgColor: { rgb: colors[C - (numCols - 6)] || "FFFFFF" } };
              if (C >= numCols - 6 && C <= numCols - 1) cell.s.font.color = { rgb: "000000" };
            }
          }
          if (R >= 7 && R < lastDataRow) {
            if (C === 1) cell.s.alignment.horizontal = "left";
            if (C >= 2 && C < 2 + datesCount) cell.s.alignment.horizontal = "center";
            if (C === numCols - 3) { cell.s.numFmt = "0%"; cell.s.alignment.horizontal = "center"; }
            if (C === numCols - 4 && cell.v === "ALERTA") {
              cell.s.font = { bold: true, color: { rgb: "FFFFFF" } };
              cell.s.fill = { fgColor: { rgb: "C00000" } };
            }
          }
        }
      }
      worksheet['!cols'] = [
        { wch: 6 }, { wch: 42 },
        ...Array(datesCount).fill({ wch: 4 }),
        { wch: 6 }, { wch: 6 }, { wch: 10 }, { wch: 6 }, { wch: 10 }, { wch: 12 }, { wch: 20 }
      ];
      worksheet['!freeze'] = { xSplit: 2, ySplit: 7, topLeftCell: "C8", activePane: "bottomRight" };
    };

    const levelLabel = getLevelLabel().toUpperCase();

    const consDayLabels = allWorkingDates.map(dateStr => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return dayNames[new Date(y, m - 1, d, 12, 0, 0).getDay()];
    });
    const monthNamesHeader = ["", "", ...monthGroups.flatMap(g => [g.label.toUpperCase(), ...Array(g.count - 1).fill("")])];
    const consHeaders = ["N°", "APELLIDOS Y NOMBRES", ...allWorkingDates.map(d => d.split('-')[2]), "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"];

    filteredClassrooms.forEach(classroom => {
      const data = classroom.students.map((student, idx) => {
        let mP = 0, mT = 0, mF = 0, mJ = 0;
        const attRow = allWorkingDates.map(date => {
          const record = currentRangeMap[student.id]?.[date];
          if (!record) return "";
          const status = record.status;
          if (status === AttendanceStatus.PRESENT) { mP++; return 'P'; }
          if (status === AttendanceStatus.LATE || status === AttendanceStatus.JUSTIFIED_LATE) { mT++; return status === AttendanceStatus.LATE ? 'T' : 'TJ'; }
          if (status === AttendanceStatus.ABSENT) { mF++; return 'F'; }
          if (status === AttendanceStatus.JUSTIFIED_ABSENCE) { mJ++; return 'J'; }
          return "";
        });
        const total = mP + mT + mF + mJ;
        const pct = total > 0 ? (mP + mJ) / total : 0;
        const fAbsPct = total > 0 ? Math.round((mF / total) * 100) : 0;
        const mFValue = \`\${mF} [\${fAbsPct}%]\`;
        return [idx + 1, student.name.toUpperCase(), ...attRow, mP, mT, mFValue, mJ, pct, mF > 5 ? "ALERTA" : "", student.parentPhone || ""];
      });

      const consSheetData = [
        ["❤️❤️", \`REPORTE CONSOLIDADO ANUAL \${yearInput} - NIVEL \${levelLabel}\`, "", "", "", "", "☀️"],
        ["", "I.E. FE Y ALEGRIA 52"],
        ["", \`SECCION: \${classroom.grade} "\${classroom.section}"\`],
        ["", \`CURSO: \${classroom.course || 'AULA GENERAL'}\`],
        monthNamesHeader,
        ["N°", "APELLIDOS Y NOMBRES", ...consDayLabels, "P", "T", "F", "J", "%", "ESTADO", "TELÉFONO"],
        consHeaders,
        ...data
      ];

      const consWs = XLSX.utils.aoa_to_sheet(consSheetData);
      
      const baseMerges = [
        { s: { r: 0, c: 1 }, e: { r: 0, c: consHeaders.length - 2 } },
        { s: { r: 1, c: 1 }, e: { r: 1, c: consHeaders.length - 2 } },
        { s: { r: 2, c: 1 }, e: { r: 2, c: consHeaders.length - 2 } },
        { s: { r: 3, c: 1 }, e: { r: 3, c: consHeaders.length - 2 } }
      ];
      
      let currentCol = 2;
      monthGroups.forEach(g => {
        baseMerges.push({
          s: { r: 4, c: currentCol },
          e: { r: 4, c: currentCol + g.count - 1 }
        });
        currentCol += g.count;
      });
      
      consWs['!merges'] = baseMerges;
      applyStandardStyles(consWs, consHeaders.length, 7 + data.length, allWorkingDates.length);

      const rawSheetName = \`\${classroom.grade} "\${classroom.section}"\`;
      let sheetName = rawSheetName.replace(/[:\\\\/?*[\\]]/g, '').substring(0, 31).trim();
      if (!sheetName) sheetName = 'Asistencia';
      
      let finalName = sheetName;
      let counter = 1;
      while (workbook.SheetNames.includes(finalName)) {
        finalName = \`\${sheetName.substring(0, 27)} (\${counter})\`;
        counter++;
      }
      
      XLSX.utils.book_append_sheet(workbook, consWs, finalName);
    });

    const filename = \`ASISTENCIA_CONSOLIDADO_ANUAL_\${yearInput}_NIVEL_\${levelLabel}.xlsx\`;
    XLSX.writeFile(workbook, filename);
  };`;

  const updatedContent = content.replace(regex, replacement);
  fs.writeFileSync('src/frontend/views/AuxiliaryDashboard.tsx', updatedContent, 'utf8');
  console.log("Successfully replaced exportAllToExcel");
} else {
  console.log("Regex didn't match.");
}
