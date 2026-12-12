'use client';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const C = ['#1d4ed8', '#10b981', '#f59e0b', '#38bdf8'];
const axis = { fontSize: 11, fill: '#334155' };
export interface Day { day: string; bookings: number; delivered: number; updates: number; collected: number }
export interface Labels { bookings: string; delivered: string; updates: string; collected: string }
const short = (d: Day[]) => d.map((x) => ({ ...x, d: x.day.slice(5), collected: Number(x.collected) }));

export function ActivityChart({ data, labels }: { data: Day[]; labels: Labels }) {
  return (
    <ResponsiveContainer width="100%" height={240}><LineChart data={short(data)}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" tick={axis} /><YAxis allowDecimals={false} tick={axis} width={30} /><Tooltip /><Legend />
      <Line type="monotone" dataKey="bookings" name={labels.bookings} stroke={C[0]} strokeWidth={2} dot={false} />
      <Line type="monotone" dataKey="delivered" name={labels.delivered} stroke={C[1]} strokeWidth={2} dot={false} />
      <Line type="monotone" dataKey="updates" name={labels.updates} stroke={C[2]} strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer>
  );
}
export function CountBars({ data, name, color = 0 }: { data: { d: string; v: number }[]; name: string; color?: number }) {
  return (
    <ResponsiveContainer width="100%" height={240}><BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" tick={axis} /><YAxis allowDecimals={false} tick={axis} width={30} /><Tooltip />
      <Bar dataKey="v" name={name} fill={C[color]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
  );
}
export function CollectedChart({ data, label }: { data: Day[]; label: string }) {
  return (
    <ResponsiveContainer width="100%" height={240}><BarChart data={short(data)}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="d" tick={axis} /><YAxis tick={axis} width={50} />
      <Tooltip formatter={(v: number) => `${Number(v).toFixed(3)} BHD`} /><Bar dataKey="collected" name={label} fill={C[1]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
  );
}

export interface HubPoint { name: string; active: number; delivered: number; pending: number }
export function HubCompareChart({ data, labels }: { data: HubPoint[]; labels: { active: string; delivered: string; pending: string } }) {
  return (
    <ResponsiveContainer width="100%" height={280}><BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={axis} /><YAxis allowDecimals={false} tick={axis} width={30} /><Tooltip /><Legend />
      <Bar dataKey="active" name={labels.active} fill={C[0]} radius={[4, 4, 0, 0]} /><Bar dataKey="delivered" name={labels.delivered} fill={C[1]} radius={[4, 4, 0, 0]} /><Bar dataKey="pending" name={labels.pending} fill={C[2]} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
  );
}
