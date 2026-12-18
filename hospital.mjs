// The arithmetic of a hospital bill check.
//
// A bill is a list of charges, a discount, tax on something, and a deposit already paid. This module does
// that arithmetic in integer paise and nothing else. It does not decide whether GST applies to a service,
// which rate applies, or whether a charge is justified: the reader types the rate the bill states and says
// what the bill charges it on. The page states arithmetic; the hospital states the tariff.
//
// Every figure a reader sees is computed here, once, and the net is the sum of the figures displayed, so a
// statement adds up in front of a billing clerk rather than only in the engine.

/** Rupees (a number, or a string as typed) to integer paise, half away from zero. */
export function toPaise(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,]/g, '').replace(/^[₹$€£]/, '');
  if (!/^-?\d*(?:\.\d*)?$/.test(cleaned) || cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const negative = cleaned.startsWith('-');
  const [whole, fraction = ''] = (negative ? cleaned.slice(1) : cleaned).split('.');
  if (fraction.length > 2) return null; // a bill is not stated in tenths of a paisa
  const minor = BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2));
  return negative ? -minor : minor;
}

/** A quantity: up to three decimals, which is what a per-day or per-unit charge needs. */
export function toQuantity(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const cleaned = String(value).replace(/[\s,]/g, '');
  if (!/^\d*(?:\.\d*)?$/.test(cleaned) || cleaned === '' || cleaned === '.') return null;
  const [whole, fraction = ''] = cleaned.split('.');
  if (fraction.length > 3) return null;
  return BigInt(whole || '0') * 1000n + BigInt((fraction + '000').slice(0, 3));
}

/** Quantity (thousandths) times rate (paise) to a line total in paise, rounded half away from zero. */
export function lineTotalPaise(quantityThousandths, ratePaise) {
  const numerator = quantityThousandths * ratePaise;
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const rounded = (2n * magnitude + 1000n) / 2000n;
  return negative ? -rounded : rounded;
}

/** Percent as typed to hundredths of a percent, so 4.25% is exact. */
export function toPercentHundredths(value) {
  if (value === null || value === undefined || String(value).trim() === '') return 0n;
  const cleaned = String(value).replace(/[\s,%]/g, '');
  if (!/^\d*(?:\.\d*)?$/.test(cleaned) || cleaned === '' || cleaned === '.') return null;
  const [whole, fraction = ''] = cleaned.split('.');
  if (fraction.length > 2) return null;
  return BigInt(whole || '0') * 100n + BigInt((fraction + '00').slice(0, 2));
}

/** A percentage (hundredths of a percent) of an amount (paise), rounded half away from zero. */
export function percentOfPaise(amountPaise, percentHundredths) {
  const numerator = amountPaise * percentHundredths;
  const negative = numerator < 0n;
  const magnitude = negative ? -numerator : numerator;
  const rounded = (2n * magnitude + 10000n) / 20000n;
  return negative ? -rounded : rounded;
}

const TOLERANCE_PAISE = 100n; // one rupee, stated on the page in words

// The formatter is not defined here. It lives in money.mjs, which each builder inlines into the page it writes, so
// the rule exists once and the page still ships it without a second request.
import { formatMoney, amount } from './money.mjs';

export { formatMoney, amount };

const ERRORS = {
  noLines: 'Add at least one charge: a description, a quantity and a rate.',
  badLine: 'Every charge needs a quantity above zero and a rate. Check the line marked below.',
  badQuantity: 'A quantity must be a number above zero, up to three decimals.',
  badRate: 'A rate must be an amount, up to two decimals.',
  badDiscount: 'A discount must be zero or more, and not more than the bill.',
  badTax: 'Tax must be a percentage between 0 and 100.',
  badPaid: 'An amount already paid must be zero or more.',
  badPrinted: 'The printed total must be an amount, or left empty if the bill does not state one.',
};

/**
 * Check one bill.
 *
 * input: { currency, lines: [{ description, quantity, rate, taxable }], discount, taxPct, taxBase,
 *          paid, printed }
 *   taxBase: 'subtotal' (tax on everything) or 'taxable' (tax only on lines marked taxable)
 *
 * Returns { ok, errors, lines, subtotalPaise, taxPaise, discountPaise, paidPaise, netPaise,
 *           printedPaise, differencePaise, verdict, verdictText, headline, diagnosis, statement }
 *   headline: the delta in one line for the card's head; diagnosis: the sentence that used to trail it
 *   verdict: 'match' | 'differs' | 'absent' | 'cannot'
 */
export function checkBill(input = {}) {
  const currency = input.currency || '₹';
  const errors = [];
  const linesIn = Array.isArray(input.lines) ? input.lines : [];
  const lines = [];

  for (const [index, raw] of linesIn.entries()) {
    const description = String((raw && raw.description) || '').trim();
    const quantity = toQuantity(raw && raw.quantity);
    const rate = toPaise(raw && raw.rate);
    if (!description && quantity === null && rate === null) continue; // a row nobody filled
    if (quantity === null || quantity <= 0n) { errors.push(`${ERRORS.badQuantity} Line ${index + 1}.`); continue; }
    if (rate === null) { errors.push(`${ERRORS.badRate} Line ${index + 1}.`); continue; }
    lines.push({
      description: description || `Charge ${index + 1}`,
      quantityThousandths: quantity,
      ratePaise: rate,
      totalPaise: lineTotalPaise(quantity, rate),
      taxable: Boolean(raw && raw.taxable),
    });
  }
  if (lines.length === 0 && errors.length === 0) errors.push(ERRORS.noLines);

  const subtotalPaise = lines.reduce((sum, line) => sum + line.totalPaise, 0n);

  let discountPaise = 0n;
  const discountRaw = String(input.discount === undefined || input.discount === null ? '' : input.discount).trim();
  if (discountRaw !== '') {
    const parsed = toPaise(discountRaw);
    if (parsed === null || parsed < 0n) errors.push(ERRORS.badDiscount);
    else if (parsed > subtotalPaise) errors.push(ERRORS.badDiscount);
    else discountPaise = parsed;
  }

  const taxHundredths = toPercentHundredths(input.taxPct);
  if (taxHundredths === null || taxHundredths < 0n || taxHundredths > 10000n) errors.push(ERRORS.badTax);

  let paidPaise = 0n;
  const paidRaw = String(input.paid === undefined || input.paid === null ? '' : input.paid).trim();
  if (paidRaw !== '') {
    const parsed = toPaise(paidRaw);
    if (parsed === null || parsed < 0n) errors.push(ERRORS.badPaid);
    else paidPaise = parsed;
  }

  let printedPaise = null;
  const printedRaw = String(input.printed === undefined || input.printed === null ? '' : input.printed).trim();
  if (printedRaw !== '') {
    const parsed = toPaise(printedRaw);
    if (parsed === null || parsed < 0n) errors.push(ERRORS.badPrinted);
    else printedPaise = parsed;
  }

  if (errors.length) return { ok: false, errors, lines: [], verdict: 'cannot', verdictText: errors[0], statement: '' };

  // Tax is charged on the base the bill states. The reader picks it; the page does not.
  const taxablePaise = lines.filter((line) => line.taxable).reduce((sum, line) => sum + line.totalPaise, 0n);
  const taxBase = input.taxBase === 'taxable' ? 'taxable' : 'subtotal';
  const taxBasePaise = taxBase === 'taxable' ? taxablePaise : subtotalPaise;
  const taxPaise = percentOfPaise(taxBasePaise, taxHundredths || 0n);

  // The net is the sum of the figures displayed, so the statement adds up in front of a clerk.
  const netPaise = subtotalPaise + taxPaise - discountPaise - paidPaise;

  // The card's head is three parts: the badge carries the verdict, the headline carries the delta in one line, and
  // the diagnosis - which of the two figures is on the bill and not in the charges - goes in the meta slot. The
  // verdictText below is the sentence the letter and the statement quote, so it stays whole and unchanged; the head
  // is built from the same figures beside it rather than by cutting that sentence up.
  let verdict = 'absent';
  let differencePaise = null;
  let verdictText = 'This bill states no total to check, so the arithmetic stands on its own.';
  let headline = verdictText;
  let diagnosis = '';
  if (printedPaise !== null) {
    differencePaise = printedPaise - netPaise;
    const magnitude = differencePaise < 0n ? -differencePaise : differencePaise;
    const direction = differencePaise > 0n ? 'below' : 'above';
    if (magnitude === 0n) {
      verdict = 'match';
      verdictText = `The charges add to ${formatMoney(netPaise, currency)}, the amount the bill states.`;
      headline = verdictText;
    } else if (magnitude <= TOLERANCE_PAISE) {
      verdict = 'match';
      verdictText = `The charges come to ${formatMoney(netPaise, currency)}, which is ${amount(differencePaise, currency)} away from the ${formatMoney(printedPaise, currency)} the bill states. A difference inside one rupee is the bill's rounding, not a difference in the charge.`;
      headline = `The charges come to ${formatMoney(netPaise, currency)}, ${amount(differencePaise, currency)} ${direction} the ${formatMoney(printedPaise, currency)} the bill states.`;
      diagnosis = "A difference inside one rupee is the bill's rounding, not a difference in the charge.";
    } else {
      verdict = 'differs';
      verdictText = `The charges come to ${formatMoney(netPaise, currency)}, which is ${amount(differencePaise, currency)} ${direction} the ${formatMoney(printedPaise, currency)} the bill states. That is larger than the bill's rounding, so one of these is on the bill and not in the charges above, or the other way round: a charge, a discount, the tax base, or the deposit.`;
      headline = `${amount(differencePaise, currency)} ${direction} the ${formatMoney(printedPaise, currency)} the bill states.`;
      // The verdict comes first now, so the charges are below this sentence on the card: it names them without a
      // direction, and the letter keeps its own wording through verdictText.
      diagnosis = "That is larger than the bill's rounding, so one of these is on the bill and not in the charges you typed, or the other way round: a charge, a discount, the tax base, or the deposit.";
    }
  }

  const statement = statementText({
    currency, lines, subtotalPaise, taxPaise, taxHundredths, taxBase, taxablePaise,
    discountPaise, paidPaise, netPaise, printedPaise, differencePaise, verdict, verdictText,
  }, input.meta || {});

  return {
    ok: true, errors: [], lines, subtotalPaise, taxPaise, taxHundredths, taxBase, taxablePaise,
    discountPaise, paidPaise, netPaise, printedPaise, differencePaise, verdict, verdictText, headline, diagnosis, statement,
  };
}

export const TOOL_URL = 'https://aeiouvcode.github.io/micro-tools/hospital-bill-check.html';

/**
 * The letter to the hospital's billing desk. The statement is the record; this is the message, and the desk
 * has not seen the page, so every figure is written out in it. Both are built from the same result with the
 * same formatter, so a figure cannot appear in the letter that the statement does not carry - the standing
 * tenth prediction - and a difference is stated as a difference to be explained, never as an overcharge.
 */
export function hbMessage(result, meta = {}) {
  if (!result || !result.ok || result.verdict === 'none') return '';
  const c = result.currency || '\u20b9';
  const out = [];
  const bill = [meta.hospital, meta.billRef].filter(Boolean).join(', ');
  out.push('Subject: the charges on my hospital bill' + (bill ? ' (' + bill + ')' : ''));
  out.push('');
  out.push('Hello,');
  out.push('');
  out.push('I have gone through the charges on my bill line by line, multiplying each quantity by its rate and applying the tax and the discount shown on it.');
  out.push('');
  // The charge line names every part that is not zero. When the bill has no tax, no discount and nothing already
  // paid, the parts are all zero and 'leaving 15,00.00' only repeats the figure it just gave, so it is left out.
  const parts = [
    'The charges come to ' + formatMoney(result.subtotalPaise, c),
    result.taxPaise > 0n ? 'with tax of ' + formatMoney(result.taxPaise, c) : '',
    result.discountPaise > 0n ? 'less a discount of ' + formatMoney(result.discountPaise, c) : '',
    result.paidPaise > 0n ? 'less ' + formatMoney(result.paidPaise, c) + ' already paid' : '',
  ].filter(Boolean);
  const nothingOff = result.taxPaise === 0n && result.discountPaise === 0n && result.paidPaise === 0n;
  out.push(parts.join(', ') + (nothingOff ? '.' : ', leaving ' + formatMoney(result.netPaise, c) + '.'));
  out.push('');
  if (result.verdict === 'match') {
    out.push('That is the figure the bill states, so the arithmetic on the bill holds as far as the rates on it go.');
    out.push('');
    out.push('Could you confirm that nothing further is outstanding on this bill?');
  } else if (result.verdict === 'differs') {
    out.push('The bill states ' + formatMoney(result.printedPaise, c) + ', which is ' + formatMoney(result.differencePaise < 0n ? -result.differencePaise : result.differencePaise, c) + (result.differencePaise > 0n ? ' above' : ' below') + ' that figure.');
    out.push('');
    out.push('Could you tell me which line, discount, tax base or deposit accounts for the difference, so I can check it against the bill?');
  } else {
    // 'absent': the bill states no total, which the page invites by asking for one only if the bill has one. There
    // is no figure to compare against, and formatting the null that stands for it threw on every keystroke, so the
    // letter box stayed empty on a path the page offers. The letter asks for the total instead of inventing one.
    out.push('The bill does not state a total, so I have nothing on it to check my own figure against.');
    out.push('');
    out.push('Could you confirm the total on the bill, so I can check it against the charges above?');
  }
  out.push('');
  // The letter asks the recipient to confirm the figures, so it gives them the working. One sentence rather
  // than a bare URL after the signature, which would read as a footer. Decided 18 December for the move-out
  // letter (ledger-runs/DECISION-2026-12-18-letter-reference.md) and applied to every page whose letter asks for
  // confirmation: a tool that asks someone to confirm a number and will not show them the number is the same
  // defect on one page or seven. THIS FILE IS THE SOURCE - the page is generated from it by tests/build-*.mjs.
  out.push('');
  out.push(`The working is at https://aeiouvcode.github.io/micro-tools/hospital-bill-check.html if you want to check any line.`);
  out.push('Thank you,');
  return out.join('\n');
}

/** The forwardable text: every line, every figure, and the question to ask, without the page. */
export function statementText(result, meta = {}) {
  const c = result.currency || '₹';
  const out = ['Hospital bill check'];
  if (meta.hospital) out.push(meta.hospital);
  if (meta.billRef) out.push(meta.billRef);
  out.push('');
  for (const line of result.lines) {
    out.push(`${line.description}: ${formatMoney(line.ratePaise, c)} × ${Number(line.quantityThousandths) / 1000} = ${formatMoney(line.totalPaise, c)}${line.taxable ? ' (taxable)' : ''}`);
  }
  out.push('');
  out.push(`Charges: ${formatMoney(result.subtotalPaise, c)}`);
  if (result.taxPaise > 0n) {
    out.push(`Tax at ${Number(result.taxHundredths) / 100}% on ${result.taxBase === 'taxable' ? 'the taxable charges' : 'the charges'}: ${formatMoney(result.taxPaise, c)}`);
  }
  if (result.discountPaise > 0n) out.push(`Less discount: ${formatMoney(result.discountPaise, c)}`);
  if (result.paidPaise > 0n) out.push(`Less already paid: ${formatMoney(result.paidPaise, c)}`);
  out.push(`Amount due: ${formatMoney(result.netPaise, c)}`);
  out.push('');
  out.push(`Verdict: ${result.verdict === 'match' ? 'MATCH' : result.verdict === 'differs' ? 'DIFFERS' : 'NO TOTAL STATED'}. ${result.verdictText}`);
  out.push('');
  out.push('This page checks the arithmetic of the bill against the figures on it. It does not decide whether a charge or a tax rate is correct: the hospital and its published tariff do.');
  out.push(TOOL_URL);
  return out.join('\n');
}
