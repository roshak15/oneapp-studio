(async () => {
  try {
    const html2pdf = (await import('html2pdf.js')).default;
    console.log(typeof html2pdf);
  } catch (e) {
    console.log(e);
  }
})();
