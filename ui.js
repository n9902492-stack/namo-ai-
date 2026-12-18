import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
const wave = require('./assets/wave.webp');
const save = require('./assets/save.webp');

export const c = { night:'#051F20', forest:'#0B2B26', pine:'#163832', teal:'#235347', sage:'#8EB69B', mint:'#DAF1DE', paper:'#F2F7EF', white:'#FFFFFF', muted:'#4C685D', border:'#DCE9DD', pink:'#962F49', gold:'#F6D78A' };
export const Icon = ({name, size=21, color=c.teal}) => <Ionicons name={name} size={size} color={color}/>;
export const T = ({children, style, ...props}) => <Text {...props} style={[s.text,style]}>{children}</Text>;
export const Small = ({children, style}) => <T style={[s.small,style]}>{children}</T>;
export const Title = ({children, style}) => <T style={[s.title,style]}>{children}</T>;
export const Card = ({children,style}) => <View style={[s.card,style]}>{children}</View>;
export const Row = ({children,style}) => <View style={[s.row,style]}>{children}</View>;
export function Button({title, onPress, icon, soft, small, disabled}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={() => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(()=>{});
    onPress?.();
  }} style={({pressed})=>[s.button,soft&&s.soft,small&&s.compact,(pressed||disabled)&&{opacity:.65}]}>
    {icon&&<Icon name={icon} size={17} color={soft?c.teal:c.white}/>}
    <T style={[s.buttonText,soft&&{color:c.teal}]}>{title}</T>
  </Pressable>;
}
export function Field({label, value, onChangeText, ...props}) {
  return <View style={s.field}><Small style={s.label}>{label}</Small>
    <TextInput accessibilityLabel={label} placeholderTextColor="#617B6E" style={s.input} value={String(value ?? '')} onChangeText={onChangeText} {...props}/>
  </View>;
}
export function Chips({items, value, onChange}) {
  return <View style={s.chips}>{items.map(item=><Pressable key={item} accessibilityRole="button" accessibilityState={{selected:value===item}} onPress={()=>onChange(item)} style={[s.chip,value===item&&s.activeChip]}>
    <Small style={value===item&&{color:c.white}}>{item}</Small>
  </Pressable>)}</View>;
}
export function Progress({value, color=c.teal}) {
  return <View style={s.track}><View style={[s.fill,{backgroundColor:color,width:Math.max(0,Math.min(100,value*100))+'%'}]}/></View>;
}
export const Gradient = ({children,style,colors=[c.night,c.teal]}) => <LinearGradient colors={colors} start={{x:0,y:0}} end={{x:1,y:1}} style={[s.gradient,style]}>{children}</LinearGradient>;
const moods = {
  wave: { icon:'sparkles', label:'Nemo is waving', time:1050, height:6, tilt:5, source:wave },
  think: { icon:'ellipsis-horizontal', label:'Nemo is thinking', time:490, height:3, tilt:8, source:wave },
  listen: { icon:'mic', label:'Nemo is listening', time:430, height:3, tilt:2, source:wave },
  happy: { icon:'star', label:'Nemo is happy', time:420, height:12, tilt:8, source:save },
  save: { icon:'heart', label:'Nemo is cheering on your savings', time:1000, height:5, tilt:4, source:save },
  concerned: { icon:'help', label:'Nemo is checking in', time:1200, height:2, tilt:4, source:wave },
};
export function Mascot({mood='wave',size=110,onPress,showMood=true}) {
  const phase = useRef(new Animated.Value(0)).current;
  const selected=moods[mood];
  useEffect(()=>{
    const timing = toValue => Animated.timing(phase, {toValue,duration:selected.time,easing:Easing.inOut(Easing.sin),useNativeDriver:Platform.OS!=='web'});
    const animation = Animated.loop(Animated.sequence([timing(1),timing(0),timing(-1),timing(0)]));
    animation.start();
    return ()=>{animation.stop();phase.setValue(0);};
  },[phase,selected]);
  const tilt = phase.interpolate({inputRange:[-1,1],outputRange:[-selected.tilt+'deg',selected.tilt+'deg']});
  return <Pressable accessibilityLabel={selected.label} accessibilityRole={onPress?'button':undefined} onPress={onPress} style={{width:size,height:size}}>
    <Animated.View style={{transform:[{translateY:phase.interpolate({inputRange:[-1,1],outputRange:[0,-selected.height]})},{rotate:tilt}]}}>
      <Image source={selected.source} style={{width:size,height:size,borderRadius:size*.42,backgroundColor:'#F8F0E5'}}/>
      {showMood&&<View style={s.mood}><Icon name={selected.icon} size={size>72?15:10}/></View>}
    </Animated.View>
  </Pressable>;
}
export const s=StyleSheet.create({
  text:{color:c.night,fontSize:16,fontWeight:'500'},
  small:{color:c.muted,fontSize:13,lineHeight:19},
  title:{fontSize:34,lineHeight:41,fontWeight:'800',letterSpacing:-1.4},
  card:{backgroundColor:c.white,borderRadius:25,borderColor:c.border,borderWidth:1,padding:17,gap:11},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  button:{backgroundColor:c.teal,minHeight:48,borderRadius:16,justifyContent:'center',alignItems:'center',flexDirection:'row',gap:7,paddingHorizontal:15,paddingVertical:12},
  soft:{backgroundColor:c.mint},
  compact:{minHeight:38,paddingVertical:6,paddingHorizontal:11},
  buttonText:{color:c.white,fontSize:14,fontWeight:'800',textAlign:'center'},
  field:{gap:5},
  label:{fontWeight:'700'},
  input:{backgroundColor:c.paper,borderWidth:1,borderColor:c.border,borderRadius:13,color:c.night,minHeight:48,paddingHorizontal:13,paddingVertical:9,fontSize:16},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:7},
  chip:{backgroundColor:c.paper,borderRadius:15,paddingHorizontal:11,paddingVertical:7,borderColor:c.border,borderWidth:1},
  activeChip:{backgroundColor:c.teal,borderColor:c.teal},
  track:{height:8,borderRadius:10,backgroundColor:c.mint,overflow:'hidden'},
  fill:{height:'100%',borderRadius:10},
  gradient:{borderRadius:27,padding:20,gap:12,overflow:'hidden'},
  mood:{position:'absolute',right:0,top:1,backgroundColor:c.mint,borderRadius:20,padding:5}
});
