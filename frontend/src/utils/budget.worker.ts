import pdf from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import {reportDefinition,type ReportInput} from './budgetReport.ts';

self.onmessage=({data}:MessageEvent<ReportInput>)=>{
  try{
    pdf.createPdf(reportDefinition(data),undefined,undefined,fonts).getBuffer(bytes=>{
      const file=Uint8Array.from(bytes);
      self.postMessage(file);
    });
  }catch{self.postMessage(null);}
};
