/**
 * Renders the company logo in the top-right corner of a jsPDF document
 * preserving its original aspect ratio.
 */
export const addBrandLogoToPdf = (
  pdf: any,
  logoDataUrl?: string,
  options: { maxWidth?: number; maxHeight?: number; rightX?: number; topY?: number } = {}
): void => {
  if (!logoDataUrl) return;
  const { maxWidth = 40, maxHeight = 25, rightX = 196, topY = 10 } = options;

  try {
    const imgProps = pdf.getImageProperties(logoDataUrl);
    const ratio = imgProps.width / imgProps.height;

    let imgWidth = maxWidth;
    let imgHeight = maxWidth / ratio;

    if (imgHeight > maxHeight) {
      imgHeight = maxHeight;
      imgWidth = maxHeight * ratio;
    }

    pdf.addImage(logoDataUrl, 'PNG', rightX - imgWidth, topY, imgWidth, imgHeight);
  } catch (e) {
    console.error('Error adding logo to PDF', e);
  }
};
