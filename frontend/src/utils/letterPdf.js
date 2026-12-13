export const downloadFormalLetterPdf = ({ title, recipient, subject, body, applicantName, villageAddress, district, mobile }) => {
  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  const win = window.open('', '_blank', 'width=820,height=920');
  const htmlDoc = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Krishi-Sarthi_${esc(title || 'Application')}</title>
  <style>
    body { font-family: 'Noto Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 36px; background: #f5f5f4; color: #1a1f1c; }
    .doc { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #d6d3d1; padding: 44px; line-height: 1.7; font-size: 15px; }
    .hdr { border-bottom: 2px solid #1b6b3a; padding-bottom: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; font-size: 12px; color: #5b645f; }
    .sig { margin-top: 38px; border-top: 1px dashed #d6d3d1; padding-top: 16px; font-size: 13px; display: flex; justify-content: space-between; }
    @media print { body { background: #fff; padding: 0; } .doc { border: none; padding: 12px; } }
  </style>
</head>
<body>
  <div class="doc">
    <div class="hdr">
      <span><b style="color:#1b6b3a;">Krishi-Sarthi Patra-Lekhak</b> &bull; Formal Citizen Application</span>
      <span>Date: ${new Date().toLocaleDateString('en-IN')}</span>
    </div>
    <div>${formattedBody}</div>
    <div class="sig">
      <div>
        <div><b>Applicant:</b> ${esc(applicantName || 'Verified Farmer')}</div>
        <div><b>Address:</b> ${esc(villageAddress || '')}, ${esc(district || '')}</div>
        <div><b>Contact:</b> ${esc(mobile || '')}</div>
      </div>
      <div style="text-align:right;padding-top:18px;">
        <div>___________________________</div>
        <div>Signature / Thumb Impression</div>
      </div>
    </div>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 250); };</script>
</body>
</html>`;
  if (!win) {
    try {
      const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Krishi-Sarthi_${String(title || 'Application').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch {
      return false;
    }
  }
  win.document.write(htmlDoc);
  win.document.close();
  return true;
};
