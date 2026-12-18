// The two gates every money page passes before it is written, on the parent's instruction of 17 December 2026.
//
// 1. The page states the period it applies to and the date it was built, VISIBLY - not in a comment. A tax page
//    without an as-of date is a page that will be wrong eventually and will not say so.
// 2. Every figure traces to a source that carries a URL and the date it was read. A figure that cannot be traced
//    does not build.
//
// They are gates rather than conventions because the failure they prevent is silent: the numbers stay right while
// the instrument they belong to is repealed. That nearly shipped here - the rebate was about to be cited as section
// 87A of the Income-tax Act, 1961 after the 2025 Act had replaced it.
export const BUILT_ON = '17 December 2026';

export function periodLine(period, instrument) {
  if (!period || !String(period).trim()) throw new Error('build-gates: the page must name the period it applies to');
  if (!instrument || !String(instrument).trim()) throw new Error('build-gates: the page must name the instrument its figures come from');
  return 'Applies to ' + String(period).trim() + '. Figures from ' + String(instrument).trim()
    + '. Built on ' + BUILT_ON + '. If you are reading this after that date, check the figures against the source above before relying on them.';
}

export function assertTraceable(prov) {
  const source = String((prov && prov.source) || '');
  if (!/https?:\/\/|\.gov\.in|incometaxindia/.test(source)) {
    throw new Error('build-gates: the provenance source must carry a URL or an official domain, not just a name: ' + source);
  }
  if (!/\d{4}/.test(String((prov && prov.checkedOn) || ''))) {
    throw new Error('build-gates: the provenance must carry the date the source was read');
  }
  return prov;
}
