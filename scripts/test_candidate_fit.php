<?php
require __DIR__.'/../backend/candidate_fit/analysis.php';
function check($condition,$message){if(!$condition)throw new RuntimeException($message);}
$fixture=json_decode(file_get_contents(__DIR__.'/../src/features/candidateFit/fixtures/analysis.json'),true);
check(cfValidate($fixture)===$fixture,'Valid report changed during PHP normalization.');
$invalid=$fixture;$invalid['overall_match_percent']=110.7;$invalid['category_scores']['required_skills']=-2;
$normalized=cfValidate($invalid);check($normalized['overall_match_percent']===100&&$normalized['category_scores']['required_skills']===0,'Score clamping failed.');
foreach([[],['resumeText'=>'','requirementText'=>'JD'],['resumeText'=>str_repeat('a',100001),'requirementText'=>'JD']] as $input){try{cfInput($input);throw new LogicException('Invalid input accepted');}catch(InvalidArgumentException $e){}}
$input=cfInput(['resumeText'=>'Synthetic React developer','requirementText'=>'React experience']);$payload=cfPayload($input);
check($payload['model']==='gpt-4o-mini'&&$payload['temperature']===0&&$payload['max_tokens']===4096,'Reference model settings changed.');
check($payload['messages'][1]['content']==="<job_requirement>\nReact experience\n</job_requirement>\n\n<resume>\nSynthetic React developer\n</resume>\n\nAnalyze the candidate as instructed. Return strict JSON only.",'User message differs from reference.');
$body=['choices'=>[['finish_reason'=>'stop','message'=>['content'=>json_encode($fixture)]]]];check(cfParse($body)===$fixture,'Response parsing failed.');
$body['choices'][0]['finish_reason']='length';try{cfParse($body);throw new LogicException('Incomplete result accepted');}catch(RuntimeException $e){}
$fixture['recommendation']='Invented';try{cfValidate($fixture);throw new LogicException('Invalid recommendation accepted');}catch(RuntimeException $e){}
echo "PHP input validation, reference payload, score normalization and response parsing passed.\n";
if(in_array('--live',$argv,true)){
 $sample=file_get_contents(__DIR__.'/../src/features/candidateFit/lib/sample.js');$parts=[];foreach(['RESUME','REQUIREMENT','LINKEDIN'] as $name){preg_match('/export const SAMPLE_'.$name.' = `([\s\S]*?)`;/',$sample,$m);$parts[$name]=$m[1];}
 $settings=cfSettings('C:/xampp/htdocs/E2E_Tracking');check(strlen($settings['key'])>20,'No private key configured.');
 $result=cfAnalyze(cfInput(['resumeText'=>$parts['RESUME'],'requirementText'=>$parts['REQUIREMENT'],'linkedinText'=>$parts['LINKEDIN']]),$settings);
 file_put_contents(__DIR__.'/../.server-audit/candidate-fit-live-result.json',json_encode($result,JSON_PRETTY_PRINT));
 echo 'Live fictional-sample analysis passed: '.$result['overall_match_percent'].'%, '.$result['recommendation'].', '.count($result['requirements_breakdown']).' requirements, '.count($result['interview_questions'])." questions.\n";
}
