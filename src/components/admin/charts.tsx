'use client';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const C = ['#1d4ed8', '#38bdf8', '#0f2a5c', '#f59e0b', '#10b981', '#8b5cf6'];
const axis = { fontSize: 11, fill: '#334155' };

export function DailyBookingsChart({ data }: { data: { date: string; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}><BarChart data={data.map((d) => ({ ...d, d: d.date.slice(5) }))}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" tick={axis} /><YAxis allowDecimals={false} tick={axis} width={30} />
      <Tooltip /><Bar dataKey="count" name="Bookings" fill={C[0]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
  );
}
export function MonthlyRevenueChart({ data }: { data: { month: string; revenue: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}><LineChart data={data}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" tick={axis} /><YAxis tick={axis} width={50} />
      <Tooltip formatter={(v: number) => `${Number(v).toFixed(3)} BHD`} /><Line type="monotone" dataKey="revenue" name="Revenue (BHD)" stroke={C[0]} strokeWidth={2} dot /></LineChart></ResponsiveContainer>
  );
}
export function DestinationChart({ data }: { data: { name: string; count: number }[] }) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={240}><PieChart>
      <Pie data={data} dataKey="count" nameKey="name" innerRadius={50} outerRadius={85} label>{data.map((_, i) => <Cell key={i} fill={C[i % C.length]} />)}</Pie>
      <Tooltip /><Legend /></PieChart></ResponsiveContainer>
  );
}
export function AgentChart({ data }: { data: { name: string; bookings: number; revenue: number }[] }) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={240}><BarChart data={data} layout="vertical">
      <CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={axis} /><YAxis type="category" dataKey="name" tick={axis} width={90} />
      <Tooltip /><Bar dataKey="bookings" name="Bookings" fill={C[1]} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer>
  );
}
export function CollectionChart({ data }: { data: { date: string; amount: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}><BarChart data={data.map((d) => ({ ...d, d: d.date.slice(5) }))}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" tick={axis} /><YAxis tick={axis} width={50} />
      <Tooltip formatter={(v: number) => `${Number(v).toFixed(3)} BHD`} /><Bar dataKey="amount" name="Collected (BHD)" fill={C[4]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
  );
}
const Empty = () => <p className="flex h-60 items-center justify-center text-sm text-navy-700/60">—</p>;
