import {useState} from 'react';
import {ScrollView,View,Text,TextInput,Pressable,StyleSheet} from 'react-native';
import {domains,dispositions,assessReview,type ReviewInput,type Disposition} from '../review.mjs';
const labels={finding:'Finding',no_finding:'No finding',not_applicable:'N/A',unverified:'Unverified'};
export default function Home(){
 const [input,setInput]=useState<ReviewInput>({});
 const result=assessReview(input);
 const setDomain=(id:string,patch:{status?:Disposition;note?:string})=>setInput(p=>({...p,domains:{...p.domains,[id]:{...p.domains?.[id],...patch}}}));
 return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
 <Text style={s.title}>Ten-domain defensive review</Text><Text style={s.copy}>Record manual observations using synthetic or redacted material. This worksheet does not inspect systems, independently verify evidence, grant permission or make changes. Do not enter secrets or personal data.</Text>
 {(['target','scope','owner'] as const).map(k=><View key={k}><Text style={s.label}>{k==='target'?'Target and immutable revision':k==='scope'?'Review scope and exclusions':'Responsible reviewer'}</Text><TextInput accessibilityLabel={k} maxLength={2000} multiline value={input[k]||''} onChangeText={v=>setInput(p=>({...p,[k]:v}))} style={s.input}/></View>)}
 {domains.map((d,i)=><View key={d.id} style={s.panel}><Text style={s.label}>{i+1}. {d.label}</Text><View style={s.row}>{dispositions.map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:input.domains?.[d.id]?.status===v}} onPress={()=>setDomain(d.id,{status:v})} style={[s.button,input.domains?.[d.id]?.status===v&&s.selected]}><Text style={s.label}>{labels[v]}</Text></Pressable>)}</View><TextInput accessibilityLabel={d.label+' evidence note'} placeholder="Redacted reference, rationale or missing evidence" placeholderTextColor="#a2adc1" multiline maxLength={2000} value={input.domains?.[d.id]?.note||''} onChangeText={v=>setDomain(d.id,{note:v})} style={s.input}/></View>)}
 <View style={s.panel} accessibilityLiveRegion="polite"><Text style={s.label}>{result.status==='INCOMPLETE'?'Incomplete review':'Ready for manual review'}</Text><Text style={s.copy}>{result.missing.length?result.missing.length+' incomplete fields or domains':'Independent assessment remains required.'}</Text><Text style={s.copy}>Evidence: unverified. Authority: none.</Text></View>
 <Pressable accessibilityRole="button" style={s.button} onPress={()=>setInput({})}><Text style={s.label}>Clear worksheet</Text></Pressable>
 </ScrollView>;
}
const s=StyleSheet.create({page:{padding:20,gap:16,backgroundColor:'#0e1726',flexGrow:1},title:{fontSize:25,fontWeight:'700',color:'#ecf2ff'},copy:{fontSize:16,lineHeight:23,color:'#c4d0e6'},label:{fontSize:15,fontWeight:'600',color:'#ecf2ff'},input:{minHeight:70,borderWidth:1,borderColor:'#61718e',borderRadius:9,color:'#fff',padding:12,marginTop:6,textAlignVertical:'top'},panel:{backgroundColor:'#192940',padding:15,borderRadius:12,gap:8},row:{flexDirection:'row',flexWrap:'wrap',gap:8},button:{padding:10,borderWidth:1,borderColor:'#758bad',borderRadius:8},selected:{backgroundColor:'#355680',borderColor:'#b6d8ff'}});
