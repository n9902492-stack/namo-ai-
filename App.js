import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator, Alert, KeyboardAvoidingView, Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, View, useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {c,s,Icon,T,Small,Title,Card,Row,Button,Field,Chips,Progress,Gradient,Mascot} from './ui';
import {api,session,endpoint,useVoice,watchReminders,reminders,spendingAlert} from './services';
import {categories,frequencies,monthKey,today,money,snapshot} from './finance.mjs';

const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const moneyInput={keyboardType:'decimal-pad',placeholder:'0'};
const number=x=>Number(String(x??'').replaceAll(',',''));
const tabs={Home:'grid-outline',Activity:'swap-vertical-outline',Nemo:'sparkles-outline',Plan:'pie-chart-outline',Settings:'person-circle-outline'};
const dateLabel = value => new Date(value+'-02T12:00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
const section={fontSize:20,fontWeight:'800',letterSpacing:-.3};
const white={color:c.white};
const pale={color:c.mint};
const line={flex:1};

function Confirm(title,message,onConfirm) {
  if (Platform.OS==='web') { if(globalThis.confirm(title+'\n\n'+message)) onConfirm(); }
  else Alert.alert(title,message,[{text:'Cancel',style:'cancel'},{text:'Confirm',style:'destructive',onPress:onConfirm}]);
}
function Heading({title,sub,action}) {
  return <Row><View style={line}>{sub&&<Small>{sub}</Small>}<Title>{title}</Title></View>{action}</Row>;
}
function Brand({light}) {
  return <Row style={{justifyContent:'flex-start'}}>
    <View style={styles.logo}><Icon name="sparkles" size={19}/></View>
    <T style={[styles.brand,light&&white]}>nemo</T>
  </Row>;
}
function Welcome({open}) {
  const [joy,setJoy]=useState(false);
  return <Gradient style={styles.welcome}>
    <View style={styles.orbit}/><View style={[styles.orbit,styles.innerOrbit]}/>
    <Brand light/>
    <View style={styles.mascotHero}><Mascot size={184} mood={joy?'happy':'wave'} onPress={()=>setJoy(v=>!v)}/></View>
    <View style={{gap:10}}>
      <Title style={[styles.heroTitle,white]}>{"Your money,\na little clearer."}</Title>
      <Small style={[pale,{fontSize:16,lineHeight:24}]}>Meet Nemo, your companion for spending, saving and everything in between.</Small>
    </View>
    <View style={{gap:9}}>
      <Button soft icon="arrow-forward" title="Get started" onPress={()=>open('signup')}/>
      <Pressable accessibilityRole="button" onPress={()=>open('login')} style={styles.link}><T style={pale}>I already have an account</T></Pressable>
      {Platform.OS!=='web'&&<Pressable accessibilityRole="button" onPress={()=>open('connection')} style={styles.link}><Small style={pale}>Connect to a Nemo server</Small></Pressable>}
    </View>
  </Gradient>;
}
function Connection({back,connect,busy}) {
  const [address,setAddress]=useState(endpoint.current);
  return <>
    <Heading title="Connect to Nemo" sub="Server address"/>
    <Card>
      <Field label="Nemo API URL" value={address} onChangeText={setAddress} autoCapitalize="none" keyboardType="url"/>
      <Button title="Test and save" disabled={busy} onPress={()=>connect(address)}/>
      <Button title="Back" soft onPress={back}/>
    </Card>
  </>;
}
function Auth({mode,open,complete,busy}) {
  const [form,set]=useState({name:'',email:'',password:''});
  return <>
    <Row><Button title="Back" icon="arrow-back" soft small onPress={()=>open('welcome')}/><Brand/></Row>
    <Gradient style={styles.authHero}>
      <View style={line}><Title style={white}>{mode==='signup'?'A fresh start.':'Welcome back.'}</Title><Small style={pale}>{mode==='signup'?'Create your Nemo account.':'Your money space is ready.'}</Small></View>
      <Mascot size={80}/>
    </Gradient>
    <Card>
      {mode==='signup'&&<Field label="Name" autoComplete="name" value={form.name} onChangeText={name=>set({...form,name})}/>}
      <Field label="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={form.email} onChangeText={email=>set({...form,email})}/>
      <Field label="Password" autoCapitalize="none" secureTextEntry value={form.password} onChangeText={password=>set({...form,password})}/>
      {mode==='signup'&&<Small>Use at least eight characters.</Small>}
      <Button title={mode==='signup'?'Create account':'Log in'} disabled={busy} onPress={()=>complete(mode,{...form,email:form.email.trim()})}/>
      <Button soft title={mode==='signup'?'Log in instead':'Create an account'} onPress={()=>open(mode==='signup'?'login':'signup')}/>
    </Card>
  </>;
}
const goals=['Build savings','Reduce spending','Manage bills','Reduce debt','Save for a purchase','Financial wellness'];
const challenges=['Hard to save','Overspending','Allocating my paycheck','Managing expenses','No clear plan'];
function Setup({data,save,statement,error,busy,existing,finish,step,newStep}) {
  const [voice,setVoice]=useState(false);
  const [target,setTarget]=useState('name');
  const [profile,setProfile]=useState(data.profile);
  const [plans,setPlans]=useState(data.plans);
  const setField=(name,value)=>setProfile(prev=>({...prev,[name]:value}));
  const addPlan=type=>setPlans(prev=>[...prev,{id:uid(),type,category:type==='income'?'Salary':'Other',description:'',amount:'',frequency:'Monthly'}]);
  const changePlan=(id,key,value)=>setPlans(prev=>prev.map(p=>p.id===id?{...p,[key]:value}:p));
  const [listening,toggle]=useVoice(text=>{
    const [planId,key]=target.split(':');
    const value = ['age','savings','debt','repayment','commitments','amount'].includes(key||target) ? (text.match(/[\d,.]+/)?.[0]||'') : text;
    if (!value) return error('Say the amount as digits or enter it manually.');
    if (key) changePlan(planId,key,value);
    else setField(target,value);
  },error);
  const steps=['About you','Income','Expenses','Commitments','Goals','Statement'];
  const field=(key,label,cash=false)=><Field key={key} label={label} value={profile[key]} onFocus={()=>setTarget(key)} onChangeText={v=>setField(key,v)} {...(cash?moneyInput:{})}/>;
  async function next(destination) {
    if (!profile.name.trim()) return error('Enter your name to continue.');
    const numeric=['savings','debt','repayment','commitments'];
    const cleanProfile={...profile};
    for(const key of numeric) cleanProfile[key]=number(profile[key]);
    const cleanPlans=plans.filter(p=>p.amount!=='').map(p=>({...p,amount:number(p.amount)}));
    const result=await save(current=>({...current,profile:cleanProfile,plans:cleanPlans,configured:current.configured||destination===steps.length}));
    if(result) {
      if(destination===steps.length) finish();
      else newStep(destination);
    }
  }
  return <>
    <Heading title={existing?'Financial profile':'Make Nemo yours'} sub={existing?'Settings':'Your financial setup'} action={<Mascot size={62} mood={listening?'listen':step===4?'save':'wave'}/>}/>
    <Progress value={(step+1)/steps.length}/>
    <Chips items={steps} value={steps[step]} onChange={label=>next(steps.indexOf(label))}/>
    <Row><Small>Step {step+1} of {steps.length}</Small><Button title={voice?'Switch to manual':'Switch to voice'} soft small icon="mic-outline" onPress={()=>setVoice(!voice)}/></Row>
    {voice&&<Card><Small>Tap a field, then use the microphone to dictate it. Select choices with a tap.</Small><Button title={listening?'Stop listening':'Dictate field'} icon="mic" onPress={toggle}/></Card>}
    <Card>
      <T style={section}>{steps[step]}</T>
      {step===0&&<>
        {field('name','Name')}{field('age','Age or age range')}
        <Small>Employment status</Small><Chips items={['Employed','Self-employed','Student','Between jobs','Retired']} value={profile.employment} onChange={v=>setField('employment',v)}/>
        {field('occupation','Occupation')}
      </>}
      {(step===1||step===2)&&(()=>{
        const type=step===1?'income':'expense';
        const rows=plans.filter(p=>p.type===type);
        if(type==='expense') return <>
          <Small>Enter a typical monthly amount per category. These amounts inform your estimate.</Small>
          {categories.map(category=>{
            const id='expense-'+category;
            const row=rows.find(p=>p.category===category);
            return <Field key={id} label={category} value={row?.amount??''} {...moneyInput} onFocus={()=>{
              setTarget((row?.id||id)+':amount');
              if(!row) setPlans(p=>p.some(item=>item.id===id)?p:[...p,{id,type,category,amount:'',description:'',frequency:'Monthly'}]);
            }} onChangeText={v=>changePlan(row?.id||id,'amount',v)}/>;
          })}
        </>;
        return <>
          <Small>Add your regular pay and any additional income.</Small>
          {rows.map(p=><View key={p.id} style={styles.group}>
            <Field label="Income source" value={p.category} onFocus={()=>setTarget(p.id+':category')} onChangeText={v=>changePlan(p.id,'category',v)}/>
            <Field label="Amount per payment" value={p.amount} {...moneyInput} onFocus={()=>setTarget(p.id+':amount')} onChangeText={v=>changePlan(p.id,'amount',v)}/>
            <Chips items={frequencies.filter(v=>v!=='One time')} value={p.frequency} onChange={v=>changePlan(p.id,'frequency',v)}/>
            <Button soft small title="Remove source" onPress={()=>setPlans(list=>list.filter(item=>item.id!==p.id))}/>
          </View>)}
          <Button soft title="Add income source" icon="add" onPress={()=>addPlan(type)}/>
        </>;
      })()}
      {step===3&&<>{field('savings','Current savings',true)}{field('debt','Outstanding debt',true)}{field('repayment','Monthly debt repayments',true)}{field('commitments','Other monthly commitments',true)}</>}
      {step===4&&<>
        <Small>What do you want to work on?</Small><Chips items={goals} value={profile.objective} onChange={v=>setField('objective',v)}/>
        <Small>What feels hardest right now?</Small><Chips items={challenges} value={profile.challenge} onChange={v=>setField('challenge',v)}/>
      </>}
      {step===5&&<>
        <Small>Optionally import a text PDF to add recorded transactions. You can review each row before saving.</Small>
        <Button soft title="Choose bank statement" icon="document-attach-outline" onPress={statement} disabled={busy}/>
        <Small>{data.entries.length} recorded transactions in your workspace.</Small>
      </>}
    </Card>
    <Row>{step>0&&<Button title="Back" soft onPress={()=>next(step-1)} disabled={busy}/>}<View style={line}><Button title={step===5?'Finish setup':'Save and continue'} onPress={()=>next(step+1)} disabled={busy}/></View></Row>
  </>;
}
function Home({data,setTab,show}) {
  const month=monthKey();
  const stats=snapshot(data);
  const [view,setView]=useState('Recorded');
  const estimate=view==='Estimate';
  const largest=Object.entries(stats.byCategory).sort((a,b)=>b[1]-a[1])[0];
  const budget=data.budgets.total;
  const over=budget>0&&stats.expenses>=budget;
  const name=data.profile.name.trim().split(/\s+/)[0];
  const insight=over?'You’ve reached your monthly budget. Let’s review the categories that contributed most.':largest[1]>0?`${largest[0]} is your biggest recorded expense at ${money(largest[1])}. Want to look at the breakdown?`:data.plans.length?'Your monthly estimate is ready. Add transactions as they happen to see how the month is going.':'Add your first transaction and I’ll show you where your money is going.';
  return <>
    <Row><Brand/><Pressable accessibilityLabel="Settings" onPress={()=>setTab('Settings')} style={styles.avatar}><T style={{fontWeight:'800'}}>{name[0]?.toUpperCase()}</T></Pressable></Row>
    <Heading title={'Hi, '+name+'.'} sub={dateLabel(month)}/>
    <Gradient style={{position:'relative'}}>
      <View style={[styles.orbit,{right:-96,top:-98}]}/>
      <Row><Small style={pale}>{estimate?'Estimated monthly remainder':'Recorded monthly cash flow'}</Small><Icon name="wallet-outline" color={c.sage}/></Row>
      <Title style={[white,styles.balance]}>{money(estimate?stats.forecast:stats.available)}</Title>
      <Small style={pale}>{estimate?'Based on your recurring income and planned costs.':'Income minus expenses recorded this month.'}</Small>
      <View style={styles.heroTotals}>
        <View style={line}><Small style={pale}>Income</Small><T style={white}>{money(estimate?stats.planIncome:stats.income)}</T></View>
        <View style={line}><Small style={pale}>Expenses</Small><T style={white}>{money(estimate?stats.planExpenses:stats.expenses)}</T></View>
      </View>
    </Gradient>
    <Row><Chips items={['Recorded','Estimate']} value={view} onChange={setView}/><Button title="Add entry" small icon="add" onPress={()=>show({kind:'entry'})}/></Row>
    <Card style={{backgroundColor:c.mint}}>
      <Row><View style={line}><T style={section}>Nemo’s check-in</T><Small>{insight}</Small></View><Mascot mood={over?'concerned':largest[1]?'think':'wave'} size={77} onPress={()=>setTab('Nemo')}/></Row>
      <Button title="Talk to Nemo" icon="sparkles-outline" small onPress={()=>setTab('Nemo')}/>
    </Card>
    <Card>
      <Row><T style={section}>Spending breakdown</T><Icon name="stats-chart-outline"/></Row>
      {Object.entries(stats.byCategory).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]).map(([key,value])=><View key={key} style={{gap:5}}>
        <Row><Small>{key}</Small><T>{money(value)}</T></Row><Progress value={value/stats.expenses}/>
      </View>)}
      {!stats.expenses&&<Small>Expense categories appear after you record spending.</Small>}
    </Card>
    <Row><View style={line}><Card><Small>Reported savings</Small><T>{money(data.profile.savings)}</T></Card></View><View style={line}><Card><Small>Budget remaining</Small><T>{budget?money(budget-stats.expenses):'Set a budget'}</T></Card></View></Row>
    <Row><T style={section}>Recent activity</T><Button title="See all" soft small onPress={()=>setTab('Activity')}/></Row>
    <Transactions rows={[...stats.entries].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3)} edit={entry=>show({kind:'entry',entry})}/>
  </>;
}
function Transactions({rows,edit}) {
  return <Card>{rows.length===0?<Small>No transactions for this selection.</Small>:rows.map(entry=><Pressable key={entry.id} accessibilityRole="button" onPress={()=>edit(entry)}>
    <Row style={styles.transaction}><View style={styles.tileIcon}><Icon name={entry.type==='income'?'arrow-down-outline':'arrow-up-outline'} size={18}/></View>
      <View style={line}><T>{entry.description||entry.category}</T><Small>{entry.category} · {entry.date}</Small></View>
      <T style={{color:entry.type==='income'?c.teal:c.night}}>{entry.type==='income'?'+':'−'}{money(entry.amount)}</T></Row>
  </Pressable>)}</Card>;
}
function Activity({data,show,statement}) {
  const [month,setMonth]=useState(monthKey());
  const [type,setType]=useState('All');
  const [category,setCategory]=useState('All categories');
  const months=[...new Set([monthKey(),...data.entries.map(item=>item.date.slice(0,7))])].sort().reverse();
  const rows=snapshot(data,month).entries.filter(item=>(type==='All'||item.type===type.toLowerCase())&&(category==='All categories'||item.category===category)).sort((a,b)=>b.date.localeCompare(a.date));
  return <>
    <Heading title="Activity" sub="Your recorded transactions" action={<Button title="Add entry" icon="add" small onPress={()=>show({kind:'entry'})}/>}/>
    <Button title="Import PDF statement" soft icon="cloud-upload-outline" onPress={statement}/>
    <Card>
      <Chips items={months} value={month} onChange={setMonth}/>
      <Chips items={['All','Income','Expense']} value={type} onChange={v=>{setType(v);setCategory('All categories');}}/>
      {type!=='Income'&&<Chips items={['All categories',...categories]} value={category} onChange={setCategory}/>}
    </Card>
    <Transactions rows={rows} edit={entry=>show({kind:'entry',entry})}/>
    <Card>
      <Row><View style={line}><T style={section}>Recurring income</T><Small>Used for monthly estimates</Small></View><Button title="Add source" soft small onPress={()=>show({kind:'entry',recurring:true})}/></Row>
      {data.plans.filter(p=>p.type==='income').map(p=><Row key={p.id}><View style={line}><T>{p.category}</T><Small>{money(p.amount)} · {p.frequency}</Small></View><Button title="Edit" soft small onPress={()=>show({kind:'entry',entry:p,recurring:true})}/></Row>)}
      {!data.plans.some(p=>p.type==='income')&&<Small>No recurring income sources yet.</Small>}
    </Card>
  </>;
}
function Entry({item,recurring,save,close,busy}) {
  const [form,set]=useState(item||{id:uid(),type:recurring?'income':'expense',category:recurring?'Salary':'Other',description:'',amount:'',date:today(),frequency:recurring?'Monthly':'One time'});
  const field=(key,value)=>set(p=>({...p,[key]:value}));
  async function submit(remove=false) {
    const key=recurring?'plans':'entries';
    const row={...form,amount:remove?0:number(form.amount)};
    if (!remove && row.amount<=0) return;
    if(await save(data=>({...data,[key]:remove?data[key].filter(e=>e.id!==row.id):item?data[key].map(e=>e.id===row.id?row:e):[row,...data[key]]}))) close();
  }
  return <>
    <Heading title={item?'Edit entry':recurring?'Recurring income':'New transaction'}/>
    <Card>
      {!recurring&&<Chips items={['expense','income']} value={form.type} onChange={type=>set(p=>({...p,type,category:type==='income'?'Salary':'Other'}))}/>}
      <Field label="Amount (₹)" value={form.amount} onChangeText={v=>field('amount',v)} {...moneyInput}/>
      <Small>{form.type==='income'?'Source':'Category'}</Small>
      <Chips items={form.type==='income'?['Salary','Freelance','Business','Interest','Bank credit','Other']:categories} value={form.category} onChange={v=>field('category',v)}/>
      {form.type==='income'&&<Field label="Source name" value={form.category} onChangeText={v=>field('category',v)}/>}
      <Field label="Description" value={form.description} onChangeText={v=>field('description',v)}/>
      {recurring?<><Small>Pay frequency</Small><Chips items={frequencies.filter(v=>v!=='One time')} value={form.frequency==='One time'?'Monthly':form.frequency} onChange={v=>field('frequency',v)}/></>:<Field label="Date (YYYY-MM-DD)" value={form.date} onChangeText={v=>field('date',v)}/>}
      <Button title="Save entry" disabled={busy||number(form.amount)<=0||!Number.isFinite(number(form.amount))} onPress={()=>submit()}/>
      {item&&<Button title="Delete entry" soft disabled={busy} onPress={()=>Confirm('Delete this entry?','This removes the entry from your workspace.',()=>submit(true))}/>}
    </Card>
  </>;
}
function Plan({data,show}) {
  const financial=snapshot(data);
  return <>
    <Heading title="Your plan" sub={dateLabel(monthKey())} action={<Mascot size={62} mood={data.goals.some(g=>g.saved>=g.target)?'happy':'save'}/>}/>
    <Gradient><Row><Small style={pale}>Monthly spending budget</Small><Icon name="pie-chart-outline" color={c.sage}/></Row>
      <Title style={white}>{data.budgets.total?money(data.budgets.total-financial.expenses):'Set your limit'}</Title>
      <Small style={pale}>{data.budgets.total?money(financial.expenses)+' spent of '+money(data.budgets.total):'Give this month’s spending a target.'}</Small>
      <Progress value={data.budgets.total?financial.expenses/data.budgets.total:0} color={c.sage}/>
      <Button title="Edit budgets" soft small onPress={()=>show({kind:'budget'})}/>
    </Gradient>
    {Object.entries(data.budgets.categories).filter(([,limit])=>limit>0).map(([category,limit])=><Card key={category}>
      <Row><T>{category}</T><Small>{money(financial.byCategory[category])} / {money(limit)}</Small></Row>
      <Progress value={financial.byCategory[category]/limit} color={financial.byCategory[category]>=limit?c.pink:c.teal}/>
    </Card>)}
    <Row><T style={section}>Savings goals</T><Button title="Add goal" soft small icon="add" onPress={()=>show({kind:'goal'})}/></Row>
    {!data.goals.length&&<Card><Small>Start with something you want to save for.</Small></Card>}
    {data.goals.map(goal=><Card key={goal.id}>
      <Row><View style={line}><T>{goal.name}</T><Small>{money(goal.saved)} saved of {money(goal.target)}</Small></View><Button title="Edit" soft small onPress={()=>show({kind:'goal',goal})}/></Row>
      <Progress value={goal.saved/goal.target}/>
      {goal.saved>=goal.target&&<Row><Mascot mood="happy" size={53}/><Small style={line}>You reached your goal. Nemo’s celebrating with you!</Small></Row>}
    </Card>)}
  </>;
}
function PlanForm({data,goal,budget,save,close,busy}) {
  const [form,set]=useState(budget?data.budgets:goal||{id:uid(),name:'',target:'',saved:''});
  const field=(key,v)=>set(p=>({...p,[key]:v}));
  async function submit(remove=false) {
    const result=await save(current=>budget?{...current,budgets:{total:number(form.total),categories:Object.fromEntries(Object.entries(form.categories).map(([k,v])=>[k,number(v)]))}}:
      {...current,goals:remove?current.goals.filter(g=>g.id!==form.id):[...current.goals.filter(g=>g.id!==form.id),{...form,target:number(form.target),saved:number(form.saved)}]});
    if(result) close();
  }
  return <>
    <Heading title={budget?'Edit budgets':goal?'Update savings goal':'New savings goal'} action={<Mascot size={64} mood="save"/>}/>
    <Card>{budget?<>
      <Field label="Monthly limit" {...moneyInput} value={form.total} onChangeText={v=>field('total',v)}/>
      {categories.map(category=><Field key={category} label={category} {...moneyInput} value={form.categories[category]??''} onChangeText={v=>field('categories',{...form.categories,[category]:v})}/>)}
    </>:<>
      <Field label="Goal name" value={form.name} onChangeText={v=>field('name',v)}/>
      <Field label="Target amount" {...moneyInput} value={form.target} onChangeText={v=>field('target',v)}/>
      <Field label="Saved so far" {...moneyInput} value={form.saved} onChangeText={v=>field('saved',v)}/>
    </>}
      <Button title="Save changes" disabled={busy||(!budget&&(!form.name.trim()||number(form.target)<=0))} onPress={()=>submit()}/>
      {goal&&<Button title="Delete goal" soft onPress={()=>Confirm('Delete savings goal?','This removes the goal and its progress.',()=>submit(true))}/>}
    </Card>
  </>;
}
function Statement({file,preview,rows,onRows,onClose,onImport,working,process}) {
  const change=(id,key,value)=>onRows(previous=>previous.map(row=>row.id===id?{...row,[key]:value}:row));
  const credits=rows.filter(r=>r.type==='income').reduce((total,r)=>total+(number(r.amount)||0),0);
  const debits=rows.filter(r=>r.type==='expense').reduce((total,r)=>total+(number(r.amount)||0),0);
  return <>
    <Heading title="Bank statement" sub="Review before importing"/>
    <Card>
      <Row><Icon name="document-text-outline"/><View style={line}><T>{file.name}</T><Small>{Math.max(1,Math.round((file.size||0)/1024))} KB · PDF</Small></View></Row>
      {preview?<Image source={{uri:preview}} accessibilityLabel="First page of your bank statement" style={{width:'100%',height:245,resizeMode:'contain',backgroundColor:c.paper}}/>:
        Platform.OS==='web'?React.createElement('iframe',{src:file.uri,title:'Selected PDF preview',style:{height:225,width:'100%',border:0,borderRadius:12}}):<Small>Nemo shows the first page after reading your PDF.</Small>}
      <Button title={working?'Reading statement…':rows.length?'Read PDF again':'Extract transactions'} icon="scan-outline" disabled={working} onPress={process}/>
    </Card>
    {!!rows.length&&<>
      <Card><T style={section}>{rows.length} extracted transactions</T><Small>Income {money(credits)} · Expenses {money(debits)}</Small><Small>Compare these dates, descriptions, amounts and categories with your statement.</Small></Card>
      {rows.map(row=><Card key={row.id}>
        <Chips items={['income','expense']} value={row.type} onChange={v=>{
          onRows(list=>list.map(item=>item.id===row.id?{...item,type:v,category:v==='income'?'Bank credit':'Other'}:item));
        }}/>
        <Field label="Date" value={row.date} onChangeText={v=>change(row.id,'date',v)}/>
        <Field label="Description" value={row.description} onChangeText={v=>change(row.id,'description',v)}/>
        <Field label="Amount" {...moneyInput} value={row.amount} onChangeText={v=>change(row.id,'amount',v)}/>
        {row.type==='expense'?<Chips items={categories} value={row.category} onChange={v=>change(row.id,'category',v)}/>:<Field label="Income source" value={row.category} onChangeText={v=>change(row.id,'category',v)}/>}
        <Button title="Exclude transaction" soft small onPress={()=>onRows(list=>list.filter(r=>r.id!==row.id))}/>
      </Card>)}
      <Button title="Import reviewed transactions" disabled={working} onPress={onImport}/>
    </>}
    <Button title="Return without importing" soft onPress={onClose}/>
  </>;
}
const prompts=['How much is left this month?','Where am I spending most?','How much should I save?','Can I afford a purchase?'];
function Chat({data,initialHistory,thread,setThread,send,save,error,busy}) {
  const [question,setQuestion]=useState('');
  const [history,setHistory]=useState(!!initialHistory);
  const chat=data.chats.find(item=>item.id===thread);
  const messages=chat?.messages??[];
  const [listening,toggle]=useVoice(setQuestion,error);
  const [react,setReact]=useState(false);
  const mood=listening?'listen':busy?'think':react?'happy':messages.length?'save':'wave';
  async function ask(value) {
    const text=value.trim();
    if (!text||busy) return;
    if (await send(text)) setQuestion('');
  }
  return <>
    <Row><Brand/><Button title={history?'Close history':'History'} icon="time-outline" soft small onPress={()=>setHistory(!history)}/></Row>
    <Gradient style={styles.chatHero}><View style={line}><Title style={white}>Ask Nemo</Title><Small style={pale}>{busy?'Looking through your workspace…':listening?'Listening…':'Let’s talk about your money.'}</Small></View><Mascot size={94} mood={mood} onPress={()=>setReact(v=>!v)}/></Gradient>
    {history&&<Card>
      <Row><T style={section}>Conversations</T><Button title="New chat" soft small onPress={()=>{setThread(uid());setHistory(false);}}/></Row>
      {!data.chats.length&&<Small>Your conversations will appear here.</Small>}
      {data.chats.map(item=><Row key={item.id}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Resume chat: '+(item.messages[0]?.text||'Conversation')} onPress={()=>{setThread(item.id);setHistory(false);}} style={line}><T numberOfLines={1}>{item.messages[0]?.text||'Conversation'}</T></Pressable>
        <Pressable accessibilityLabel="Delete conversation" onPress={()=>Confirm('Delete this conversation?','You will no longer see it in your history.',async()=>{
          if(await save(current=>({...current,chats:current.chats.filter(r=>r.id!==item.id)}))&&thread===item.id) setThread(uid());
        })} style={styles.tileIcon}><Icon name="trash-outline" size={18}/></Pressable>
      </Row>)}
    </Card>}
    {!messages.length&&<Card>
      <T style={section}>Where should we start?</T>
      <Small>Nemo uses your recorded activity and financial profile to answer supported questions.</Small>
      {prompts.map(prompt=><Button key={prompt} title={prompt} icon="arrow-forward" soft small disabled={busy} onPress={()=>ask(prompt)}/>)}
    </Card>}
    {messages.map((message,index)=><View key={index} style={[styles.bubble,message.role==='user'?styles.userBubble:styles.nemoBubble]}>
      <Small style={message.role==='user'?pale:{fontWeight:'800'}}>{message.role==='user'?'You':'Nemo'}</Small>
      <T style={message.role==='user'?white:{lineHeight:24}}>{message.text}</T>
    </View>)}
    <Card>
      <Field label="Message Nemo" placeholder="Ask about your finances…" maxLength={1000} value={question} onChangeText={setQuestion} onSubmitEditing={()=>ask(question)}/>
      <Row><Button title={listening?'Stop':'Voice'} soft small icon="mic-outline" onPress={toggle}/><View style={line}><Button title={busy?'Thinking…':'Send'} icon="arrow-up" disabled={busy||!question.trim()} onPress={()=>ask(question)}/></View></Row>
    </Card>
  </>;
}
function Settings({data,email,show,save,error,busy,logout,remove}) {
  async function preference(key,value) {
    const next={...data.prefs,[key]:value};
    try {
      await reminders(next,value);
      if(!await save(current=>({...current,prefs:next}))) await reminders(data.prefs);
    } catch(e) {
      await reminders(data.prefs).catch(()=>{});
      error(e.message);
    }
  }
  return <>
    <Heading title="Settings"/>
    <Card><Row><View style={line}><T style={section}>{data.profile.name}</T><Small>{email}</Small></View><Mascot size={65}/></Row>
      <Button title="Edit profile and finances" soft icon="create-outline" onPress={()=>show({kind:'profile'})}/>
    </Card>
    <Card><T style={section}>Notifications</T>
      {Platform.OS==='web'&&<Small>Preferences are saved here. Scheduled reminders are available on a native device.</Small>}
      {Object.entries({Budget:'Monthly budget reminder',Savings:'Savings goal reminder',Spending:'Spending limit alerts',Summary:'Monthly summary reminder'}).map(([key,label])=><Row key={key}><T style={line}>{label}</T><Switch accessibilityLabel={label} value={data.prefs[key]} disabled={busy} trackColor={{true:c.sage}} onValueChange={v=>preference(key,v)}/></Row>)}
    </Card>
    <Card><T style={section}>Privacy and account</T>
      <Small>Nemo stores your profile, transactions, goals and conversations in your signed-in workspace. The PDF is read for extraction and discarded. Reviewed rows are saved when you import them.</Small>
      <Button soft title="Manage conversation history" onPress={()=>show({kind:'history'})}/>
      <Button soft title="Log out" icon="log-out-outline" disabled={busy} onPress={logout}/>
      <Button soft title="Delete account" disabled={busy} onPress={()=>Confirm('Delete your account?','Your financial workspace and conversations will be permanently removed.',remove)}/>
    </Card>
  </>;
}

function Shell() {
  const [stage,setStage]=useState('loading');
  const [setupStep,setSetupStep]=useState(0);
  const [data,setData]=useState(null);
  const [token,setToken]=useState('');
  const [email,setEmail]=useState('');
  const [tab,setTab]=useState('Home');
  const [screen,show]=useState(null);
  const [thread,setThread]=useState(uid);
  const [busy,setBusy]=useState(false);
  const [notice,error]=useState('');
  const [file,setFile]=useState(null);
  const [preview,setPreview]=useState(null);
  const [rows,setRows]=useState([]);
  const lock=useRef(false);
  const scroll=useRef(null);
  const dataRef=useRef(null);
  const {width}=useWindowDimensions();
  const bodyWidth=width>=650?490:width;
  function update(next) {dataRef.current=next;setData(next);}
  useEffect(()=>{
    let mounted=true;
    (async()=>{
      try {
        await endpoint.load();
        const token=await session.get();
        if (!token) return;
        const workspace=await api('/workspace',{token});
        if(!mounted) return;
        setEmail(workspace.email);setToken(token);update(workspace.data);
        reminders(workspace.data.prefs).catch(()=>{});
      } catch(e) {
        if(e.status===401) await session.set(null);
        if(mounted&&e.status!==401) error(e.message);
      } finally {if(mounted) setStage('welcome');}
    })();
    return ()=>{mounted=false;};
  },[]);
  useEffect(()=>watchReminders(target=>{setTab(target);show(null);}),[]);
  useEffect(()=>{scroll.current?.scrollTo({y:0,animated:false});},[tab,screen?.kind,stage]);
  useEffect(()=>{if(tab==='Nemo'&&data?.chats?.length) scroll.current?.scrollToEnd({animated:true});},[data?.chats,thread]);
  function navigate(target) {setTab(target);show(null);error('');}
  async function action(work) {
    if(lock.current) return false;
    lock.current=true;setBusy(true);error('');
    try { await work(); return true; }
    catch(e) {error(e.message);return false;}
    finally {lock.current=false;setBusy(false);}
  }
  async function auth(mode,body) {
    await action(async()=>{
      const signed=await api('/auth/'+mode,{method:'POST',body});
      const workspace=await api('/workspace',{token:signed.token});
      await session.set(signed.token);
      setToken(signed.token);setEmail(signed.email);update(workspace.data);
      navigate('Home');
      reminders(workspace.data.prefs).catch(()=>{});
    });
  }
  async function save(transform) {
    return action(async()=>{
      const current=dataRef.current;
      const next=await api('/workspace',{method:'PUT',token,body:transform(current)});
      const was=snapshot(current), now=snapshot(next);
      update(next);
      if(next.prefs.Spending&&next.budgets.total>0&&was.expenses<next.budgets.total&&now.expenses>=next.budgets.total) spendingAlert().catch(()=>{});
    });
  }
  async function logout(remove=false) {
    await action(async()=>{
      await api(remove?'/account':'/logout',{method:remove?'DELETE':'POST',token});
      await session.set(null);
      await reminders({}).catch(()=>{});
      update(null);setToken('');setEmail('');setThread(uid());show(null);setStage('welcome');setSetupStep(0);
    });
  }
  async function choose() {
    try {
      const result=await DocumentPicker.getDocumentAsync({type:'application/pdf',copyToCacheDirectory:true});
      if(!result.canceled){
        setRows([]);setPreview(null);setFile(result.assets[0]);show({kind:'statement',from:screen});
        error('');
      }
    } catch {error('The document picker could not open.');}
  }
  async function process() {
    await action(async()=>{
      const body=new FormData();
      if(Platform.OS==='web') {
        const blob=file.file||await (await fetch(file.uri)).blob();
        body.append('statement',blob,file.name);
      } else body.append('statement',{uri:file.uri,name:file.name,type:'application/pdf'});
      const result=await api('/statement',{method:'POST',token,body});
      setRows(result.rows);setPreview(result.preview);
      if(result.warning) error(result.warning);
    });
  }
  const close=()=>{if(screen?.kind==='statement'){setFile(null);setRows([]);}show(screen?.from||null);error('');};
  async function importRows() {
    const invalid=rows.some(row=>!Number.isFinite(number(row.amount))||number(row.amount)<=0);
    if(invalid) return error('Enter a positive amount for each row you want to import.');
    const fingerprint=row=>JSON.stringify([row.type,row.date,row.description,number(row.amount)]);
    const existing=new Map();
    for(const row of data.entries) {
      const key=fingerprint(row);
      existing.set(key,(existing.get(key)||0)+1);
    }
    const incoming=rows.filter(row=>{
      const key=fingerprint(row);
      const count=existing.get(key)||0;
      if (count) existing.set(key,count-1);
      return count===0;
    });
    if(await save(current=>({...current,entries:[...incoming.map(row=>({...row,amount:number(row.amount)})),...current.entries]}))) {
      close();
      if(!incoming.length) error('These transactions are already in your workspace.');
    }
  }
  async function send(text) {
    return action(async()=>update(await api('/chat',{method:'POST',token,body:{id:thread,text}})));
  }
  function content() {
    if(stage==='loading') return <View style={styles.loading}><NemoLoading/></View>;
    if(stage==='connection'&&!data) return <Connection busy={busy} back={()=>{error('');setStage('welcome');}} connect={value=>action(async()=>{await endpoint.save(value);setStage('welcome');})}/>;
    if(!data) return stage==='welcome'?<Welcome open={mode=>{error('');setStage(mode);}}/>:<Auth key={stage} mode={stage} open={mode=>{error('');setStage(mode);}} complete={auth} busy={busy}/>;
    if(screen?.kind==='statement') return <Statement file={file} preview={preview} rows={rows} onRows={setRows} onClose={close} onImport={importRows} working={busy} process={process}/>;
    if(!data.configured||screen?.kind==='profile') return <Setup data={data} save={save} statement={choose} error={error} busy={busy} existing={data.configured} step={setupStep} newStep={setSetupStep} finish={()=>{setSetupStep(0);show(null);setTab(data.configured?'Settings':'Home');}}/>;
    if(screen?.kind==='entry') return <Entry item={screen.entry} recurring={screen.recurring} save={save} close={close} busy={busy}/>;
    if(screen?.kind==='goal'||screen?.kind==='budget') return <PlanForm data={data} goal={screen.goal} budget={screen.kind==='budget'} save={save} close={close} busy={busy}/>;
    if(tab==='Home') return <Home data={data} setTab={navigate} show={show}/>;
    if(tab==='Activity') return <Activity data={data} show={show} statement={choose}/>;
    if(tab==='Plan') return <Plan data={data} show={show}/>;
    if(tab==='Nemo') return <Chat key={screen?.kind||'nemo'} initialHistory={screen?.kind==='history'} data={data} thread={thread} setThread={setThread} send={send} save={save} error={error} busy={busy}/>;
    return <Settings data={data} email={email} show={target=>target.kind==='history'?(setTab('Nemo'),show(target)):show(target)} save={save} error={error} busy={busy} logout={()=>logout()} remove={()=>logout(true)}/>;
  }
  const isHistory=screen?.kind==='history';
  const showBack=screen&&!isHistory;
  const showNav=data?.configured&&(!screen||isHistory);
  return <SafeAreaView style={styles.outer}>
    <StatusBar barStyle="dark-content" backgroundColor={c.paper}/>
    <KeyboardAvoidingView style={[styles.phone,{width:bodyWidth}]} behavior={Platform.OS==='ios'?'padding':undefined}>
      {showBack&&<View style={styles.back}><Button title="Back" icon="arrow-back" soft small onPress={close}/></View>}
      {notice!==''&&<Pressable onPress={()=>error('')} style={styles.notice}><T accessibilityLiveRegion="polite" style={{color:c.pink}}>{notice}</T><Icon name="close" color={c.pink}/></Pressable>}
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        {content()}
      </ScrollView>
      {showNav&&<View style={styles.nav}>{Object.entries(tabs).map(([label,icon])=><Pressable key={label} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:tab===label}} onPress={()=>navigate(label)} style={[styles.navItem,tab===label&&styles.navActive]}>
        <Icon name={icon} color={tab===label?c.night:c.muted} size={21}/><Small style={{fontSize:11,color:tab===label?c.night:c.muted,fontWeight:tab===label?'800':'600'}}>{label}</Small>
      </Pressable>)}</View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
function NemoLoading() {
  return <><Mascot size={115}/><ActivityIndicator color={c.teal}/></>;
}
export default function App() {
  return <SafeAreaProvider><Shell/></SafeAreaProvider>;
}
const styles=StyleSheet.create({
  outer:{flex:1,alignItems:'center',backgroundColor:c.pine},
  phone:{flex:1,backgroundColor:c.paper},
  scroll:{flexGrow:1,padding:17,gap:14,paddingBottom:24},
  logo:{padding:7,borderRadius:13,backgroundColor:c.mint},
  brand:{fontSize:27,letterSpacing:-1.6,fontWeight:'900'},
  welcome:{flex:1,minHeight:590,justifyContent:'space-between',padding:25,marginTop:5},
  mascotHero:{alignItems:'center',paddingVertical:18},
  heroTitle:{fontSize:49,lineHeight:50,letterSpacing:-2.4},
  orbit:{position:'absolute',height:340,width:340,borderRadius:200,borderWidth:1,borderColor:'#8EB69B55',top:65,right:-60},
  innerOrbit:{height:280,width:280,top:95,right:-30},
  link:{padding:10,alignItems:'center'},
  authHero:{flexDirection:'row',alignItems:'center',minHeight:135},
  chatHero:{flexDirection:'row',alignItems:'center',minHeight:120},
  balance:{fontSize:40,lineHeight:45,letterSpacing:-1.4},
  avatar:{height:39,width:39,borderRadius:20,alignItems:'center',justifyContent:'center',backgroundColor:c.mint,borderWidth:1,borderColor:c.border},
  heroTotals:{flexDirection:'row',gap:15,paddingTop:12,borderTopWidth:1,borderTopColor:'#8EB69B65'},
  transaction:{minHeight:44},
  tileIcon:{padding:8,borderRadius:12,backgroundColor:c.mint},
  group:{gap:8,paddingBottom:11,borderBottomWidth:1,borderBottomColor:c.border},
  bubble:{padding:14,gap:3,borderRadius:18,maxWidth:'90%'},
  userBubble:{alignSelf:'flex-end',backgroundColor:c.teal,borderBottomRightRadius:5},
  nemoBubble:{alignSelf:'flex-start',backgroundColor:c.white,borderWidth:1,borderColor:c.border,borderBottomLeftRadius:5},
  nav:{flexDirection:'row',justifyContent:'space-around',padding:7,backgroundColor:c.white,borderTopWidth:1,borderColor:c.border},
  navItem:{flex:1,minHeight:49,alignItems:'center',justifyContent:'center',borderRadius:15},
  navActive:{backgroundColor:c.mint},
  back:{paddingHorizontal:17,paddingTop:9,alignItems:'flex-start'},
  notice:{marginHorizontal:17,marginTop:8,padding:12,borderRadius:13,backgroundColor:'#FCE7EE',flexDirection:'row',justifyContent:'space-between',gap:10},
  loading:{flex:1,minHeight:380,alignItems:'center',justifyContent:'center',gap:20},
});
