// Pure integer-cent monetary utilities to prevent IEEE-754 floating-point penny drift

function toCents(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromCents(cents) {
  const num = Number(cents);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
}

function multiplyCents(unitPriceDollars, quantity) {
  return toCents(unitPriceDollars) * Math.max(0, Math.trunc(Number(quantity) || 0));
}

function percentageOfCents(baseCents, percent) {
  return Math.round((baseCents * Number(percent)) / 100);
}

function formatCents(cents, currency = "USD") {
  const symbol = currency.toUpperCase() === "USD" ? "$" : `${currency.toUpperCase()} `;
  return `${symbol}${fromCents(cents).toFixed(2)}`;
}

module.exports = {
  toCents,
  fromCents,
  multiplyCents,
  percentageOfCents,
  formatCents,
};
