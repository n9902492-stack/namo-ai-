export const categories = ['Housing', 'Groceries', 'Transportation', 'Utilities', 'Shopping', 'Entertainment', 'Subscriptions', 'Healthcare', 'Other'];
export const frequencies = ['Monthly', 'Weekly', 'Every two weeks', 'Annual', 'One time'];
export const monthKey = () => {
  const date = new Date();
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
};
export const today = () => monthKey() + '-' + String(new Date().getDate()).padStart(2, '0');
export const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
const multiplier = { Monthly: 1, Weekly: 52 / 12, 'Every two weeks': 26 / 12, Annual: 1 / 12 };
const round = n => Math.round(n * 100) / 100;
export const empty = () => ({ configured: false, profile: { name: '', age: '', employment: '', occupation: '', objective: '', challenge: '', savings: 0, debt: 0, repayment: 0, commitments: 0 }, plans: [], entries: [], budgets: { total: 0, categories: {} }, goals: [], chats: [], prefs: { Budget: false, Savings: false, Summary: false, Spending: false } });
export function snapshot(data, month = monthKey()) {
  const entries = data.entries.filter(entry => entry.date.startsWith(month));
  const sum = (rows, type) => round(rows.filter(e => e.type === type).reduce((total, e) => total + e.amount, 0));
  const income = sum(entries, 'income');
  const expenses = sum(entries, 'expense');
  const planIncome = round(data.plans.filter(e => e.type === 'income').reduce((total, e) => total + e.amount * (multiplier[e.frequency] ?? 0), 0));
  const byCategory = Object.fromEntries(categories.map(category => [category, sum(entries.filter(e => e.category === category), 'expense')]));
  const planExpenses = round(sum(data.plans, 'expense') + data.profile.repayment + data.profile.commitments);
  return { entries, income, expenses, available: round(income - expenses), byCategory, planIncome, planExpenses, forecast: round(planIncome - planExpenses) };
}
const types = [
  ['subscriptions', /subscription|netflix|recurring/i],
  ['spend', /afford|spend more|purchase|buy|can i spend/i],
  ['commitments', /commitment|debt|repay/i],
  ['saving', /save|saving|paycheck/i],
  ['budget', /budget|spending limit/i],
  ['reduction', /reduce|cut|lower expense/i],
  ['top', /most|largest|biggest|where.*spend/i],
  ['balance', /left|balance|remaining|more than.*earn|overspend|income|expense/i],
];
export const intents = types.map(([kind]) => kind);
const intent = q => types.find(([, regex]) => regex.test(q))?.[0];
export function findIntent(question, messages) {
  const previous = [...messages].reverse().find(m => m.role === 'user' && (m.intent || intent(m.text)));
  const followUp = /^(and|what about|why|how|could|would|\d|₹)/i.test(question) || /\b(that|it|this)\b/i.test(question);
  return intent(question) ?? (followUp && previous ? previous.intent ?? intent(previous.text) : undefined);
}
export function answer(question, messages, data, kind = findIntent(question, messages)) {
  const s = snapshot(data);
  const largest = Object.entries(s.byCategory).sort((a,b) => b[1] - a[1])[0];
  const hasExpenses = s.entries.some(e => e.type === 'expense');
  const estimate = data.plans.length ? 'Your monthly plan estimates ' + money(s.forecast) + ' after planned costs.' : '';
  switch (kind) {
    case 'subscriptions':
      return hasExpenses ? 'This month, your recorded subscriptions total ' + money(s.byCategory.Subscriptions) + '. Review the recurring charges you use least before your next billing date.' : 'I need recorded expenses to calculate subscription spending. Add an expense or import a statement.';
    case 'top':
    case 'reduction':
      return largest[1] ? largest[0] + ' is your largest recorded category this month at ' + money(largest[1]) + '. Shopping and entertainment total ' + money(s.byCategory.Shopping + s.byCategory.Entertainment) + '. Review those flexible expenses first.' : 'Add or import expenses so I can identify where your money is going.';
    case 'spend': {
      const match = question.match(/(?:₹\s*)?(\d[\d,]*(?:\.\d{1,2})?)/);
      if (!s.entries.some(e => e.type === 'income')) return 'I need at least one recorded income entry to compare a purchase with your recorded cash flow. ' + estimate;
      if (!match) return 'What amount are you considering? Your recorded income minus expenses is ' + money(s.available) + '. Upcoming bills may reduce what you can spend.';
      const amount = Number(match[1].replaceAll(',', ''));
      if (!Number.isFinite(amount)) return 'Please enter a valid purchase amount in rupees.';
      return 'A purchase of ' + money(amount) + ' would leave ' + money(s.available - amount) + ' based on this month’s recorded cash flow. Check any bills and savings commitments still due.';
    }
    case 'budget': {
      const category = categories.find(name => question.toLowerCase().includes(name.toLowerCase()));
      const cap = category ? data.budgets.categories[category] : data.budgets.total;
      const spent = category ? s.byCategory[category] : s.expenses;
      if (!cap) return 'You recorded ' + money(spent) + ' in spending for this selection. Set a limit in Plan to see how much remains.';
      return 'Your budget is ' + money(cap) + ' and you recorded ' + money(spent) + ' in spending. ' + (spent > cap ? 'You are ' + money(spent - cap) + ' over the limit.' : 'You have ' + money(cap - spent) + ' remaining.');
    }
    case 'commitments':
      return 'Your profile lists ' + money(data.profile.debt) + ' in outstanding debt, ' + money(data.profile.repayment) + ' in monthly repayments and ' + money(data.profile.commitments) + ' in other monthly commitments.';
    case 'saving':
      return 'You reported ' + money(data.profile.savings) + ' in current savings. ' + (estimate || 'Add your planned income and costs to estimate what you can set aside.') + ' Reserve enough for upcoming expenses before setting a savings transfer.';
    case 'balance':
      return s.entries.length ? 'This month you recorded ' + money(s.income) + ' in income and ' + money(s.expenses) + ' in expenses. The difference is ' + money(s.available) + '. ' + estimate : 'There are no recorded transactions for this month. ' + estimate;
    default:
      return 'Which would you like to check: this month’s cash flow, your biggest expense, subscriptions, savings, or a specific purchase?';
  }
}
