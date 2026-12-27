declare module 'pdfmake/build/pdfmake.js' {
  const pdf:{createPdf:(definition:unknown,layouts:unknown,fonts:unknown,files:unknown)=>{getBuffer:(fn:(bytes:Uint8Array)=>void)=>void}};
  export default pdf;
}
declare module 'pdfmake/build/vfs_fonts.js' {
  const files:Record<string,string>;
  export default files;
}
