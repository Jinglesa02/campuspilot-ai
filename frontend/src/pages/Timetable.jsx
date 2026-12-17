import { useEffect,useState } from 'react';
import { api } from '../services/api';

const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export default function Timetable(){const [items,setItems]=useState([]);const [day,setDay]=useState(new Date().getDay());
useEffect(()=>{api('/timetable').then(setItems).catch(()=>setItems([]));},[]);
const filtered=items.filter(i=>i.day_of_week===day);
return <div className="mx-auto max-w-6xl p-4 lg:p-8"><p className="text-sm text-slate-500">Academic schedule</p><h1 className="mt-1 text-2xl font-bold lg:text-3xl">Timetable</h1><div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-3"><div className="flex min-w-[620px] gap-1">{[1,2,3,4,5,6,0].map(d=><button key={d} onClick={()=>setDay(d)} className={`h-12 flex-1 rounded-xl text-sm font-semibold ${day===d?'bg-blue-600 text-white':'text-slate-500 hover:bg-slate-50'}`}>{days[d].slice(0,3)}</button>)}</div></div><div className="mt-5 space-y-3">{filtered.map((item,i)=><div key={item.id||i} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4"><div className="w-24 text-sm font-bold text-slate-700">{item.start_time}<p className="mt-1 text-xs font-normal text-slate-400">{item.end_time}</p></div><div className="h-12 w-1 rounded-full bg-blue-500"/><div className="flex-1"><p className="font-semibold">{item.subjects?.subject_name||'Scheduled class'}</p><p className="mt-1 text-xs text-slate-500">{item.room_number||'Room TBD'} • {item.profiles?.full_name||'Faculty TBD'}</p></div></div>)}{!filtered.length&&<div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center text-sm text-slate-400">No classes scheduled for {days[day]}</div>}</div></div>;
}
