const fs=require('fs'),assert=require('assert/strict'),babel=require('@babel/core'),{spawnSync}=require('child_process'),path=require('path');
const ref=fs.readFileSync('.server-audit/CandidateFitAnalyzer-reference/supabase/functions/analyze-candidate/index.ts','utf8');
const section=ref.slice(ref.indexOf('function clampScore'),ref.indexOf('async function callOpenAI'));
const js=babel.transformSync(section,{filename:'reference.ts',presets:['@babel/preset-typescript'],configFile:false,babelrc:false}).code;
const reference=new Function(js+';return validatePayload;')();
const fixture=require('../src/features/candidateFit/fixtures/analysis.json');
const bridge=path.resolve('.server-audit/candidate-fit-parity.php');fs.writeFileSync(bridge,"<?php require __DIR__.'/../backend/candidate_fit/analysis.php';echo json_encode(cfValidate(json_decode(file_get_contents('php://stdin'),true))); ");
for(const input of [fixture,{...fixture,overall_match_percent:110.7,resume_match_percent:-9,linkedin_match_percent:null},{...fixture,category_scores:{...fixture.category_scores,required_skills:'72.6'},requirements_breakdown:[{requirement:'React',priority:'invalid',status:'invalid',source:'invalid'}]}]){
 const actual=spawnSync('C:/xampp/php/php.exe',[bridge],{input:JSON.stringify(input),encoding:'utf8'});assert.equal(actual.status,0,actual.stderr);assert.deepEqual(JSON.parse(actual.stdout),reference(input));
}
const fairness=ref.match(/const FAIRNESS_RULE = `([\s\S]*?)`;/)[1];const prompt=ref.match(/const SYSTEM_PROMPT = `([\s\S]*?)`;/)[1].replace('${FAIRNESS_RULE}',fairness);
assert.equal(fs.readFileSync('backend/candidate_fit/prompt.txt','utf8'),prompt);
console.log('Reference parity passed: exact system prompt and three normalization cases.');
