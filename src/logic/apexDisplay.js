// Die kurzen Jahresangaben der Moment-Karten stammen aus dem 20. und 21. Jahrhundert.
export function formatApexYears(text) {
  return String(text || '').replace(/\s*[’'‘](\d{2})\b/g, (_, year) => {
    const number = Number(year);
    return ` ${number <= 26 ? 2000 + number : 1900 + number}`;
  });
}
