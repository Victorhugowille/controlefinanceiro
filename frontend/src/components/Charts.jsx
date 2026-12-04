import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrencyBRL } from '../lib/formatters.js';

export function MonthlyCashflowChart({ data }) {
  if (!data || data.length === 0) {
    return <p className="card-subtitle">Sem movimentações suficientes para o gráfico mensal.</p>;
  }

  return (
    <div style={{ width: '100%', height: 290 }} aria-label="Gráfico mensal de entradas e saídas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
          <YAxis
            tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
            tickFormatter={(v) => `R$ ${Math.round(v / 1000)}k`}
          />
          <Tooltip
            formatter={(val) => formatCurrencyBRL(val)}
            contentStyle={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              borderRadius: '10px',
            }}
          />
          <Legend />
          <Bar dataKey="entradas" name="Entradas" fill="var(--income-color)" radius={[6, 6, 0, 0]} />
          <Bar dataKey="saidas" name="Saídas" fill="var(--expense-color)" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonutChart({ data }) {
  if (!data || data.length === 0) {
    return <p className="card-subtitle">Nenhuma despesa registrada no período selecionado.</p>;
  }

  return (
    <div style={{ width: '100%', height: 290 }} aria-label="Gráfico de rosca por categoria">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={58}
            outerRadius={92}
            paddingAngle={3}
          >
            {data.map((entry) => (
              <Cell key={entry.id} fill={entry.color || '#0b7a50'} />
            ))}
          </Pie>
          <Tooltip
            formatter={(val) => formatCurrencyBRL(val)}
            contentStyle={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              borderRadius: '10px',
            }}
          />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
