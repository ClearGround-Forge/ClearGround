export const HOME = import.meta.env.BASE_URL;
export const CONTACT = `${HOME}contact.html`;
export const DOCS = `${HOME}docs.html`;
export const DASHBOARD = `${HOME}dashboard.html`;

export const SECTIONS = [
  ["#detects", "What it detects"],
  ["#how", "How it works"],
  ["#watch", "Every pass"],
];

export function siteLinks(page) {
  const sections = SECTIONS.map(([hash, label]) => [page === HOME ? hash : `${HOME}${hash}`, label]);
  return [...sections, [DOCS, "Docs"], [CONTACT, "Contact"]];
}
