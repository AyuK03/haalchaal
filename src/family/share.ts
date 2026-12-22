import { Platform, Share } from 'react-native';

/** Phones share as text; the web opens a clean page and prints it (the doctor report, the story book). */
export async function shareOrPrint(title: string, text: string, html: string) {
  if (Platform.OS !== 'web') {
    await Share.share({ title, message: text });
    return;
  }
  const w = window.open('', '_blank');
  if (!w) return window.print(); // pop-ups blocked: print this page instead
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
