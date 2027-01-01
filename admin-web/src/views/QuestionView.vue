<template>
  <section>
    <div class="toolbar">
      <el-select v-model="bankId" placeholder="筛选题库" filterable clearable style="width:280px" @change="load">
        <el-option v-for="b in banks" :key="b.id" :label="`${b.subjectName} / ${b.name}`" :value="b.id" />
      </el-select>
      <el-input v-model="keyword" placeholder="搜索题干" clearable style="width:260px" @keyup.enter="load" />
      <el-button @click="load">搜索</el-button>
      <el-button type="primary" @click="openCreate">新增题目</el-button>
    </div>
    <el-card>
      <el-table :data="rows" stripe>
        <el-table-column prop="stem" label="题干" min-width="320" show-overflow-tooltip />
        <el-table-column label="类型" width="100"><template #default="{row}">{{ questionTypeLabel(row.type) }}</template></el-table-column>
        <el-table-column label="题库" min-width="180"><template #default="{row}">{{ row.bank?.subject?.name }} / {{ row.bank?.name }}</template></el-table-column>
        <el-table-column prop="score" label="分值" width="80" />
        <el-table-column label="答案" width="140"><template #default="{row}">{{ answerSummary(row) }}</template></el-table-column>
        <el-table-column label="操作" width="180"><template #default="{row}"><el-button size="small" @click="openEdit(row)">编辑</el-button><el-button size="small" type="danger" @click="remove(row.id)">删除</el-button></template></el-table-column>
      </el-table>
      <el-pagination class="pager" layout="prev, pager, next, total" :total="meta.total" :page-size="meta.pageSize" v-model:current-page="meta.page" @current-change="load" />
    </el-card>
    <el-dialog v-model="visible" :title="form.id ? '编辑题目' : '新增题目'" :width="form.type === 'python' ? 'min(1280px, 96vw)' : '980px'" destroy-on-close @closed="uploading = false">
      <el-form label-width="108px">
        <el-form-item label="题库"><el-select v-model="form.bankId" filterable style="width:100%"><el-option v-for="b in banks" :key="b.id" :label="`${b.subjectName} / ${b.name}`" :value="b.id" /></el-select></el-form-item>
        <el-form-item label="类型">
          <el-select v-model="form.type" :disabled="uploading">
            <el-option label="单选" value="single" />
            <el-option label="多选" value="multiple" />
            <el-option label="判断" value="judge" />
            <el-option label="填空" value="fill" />
            <el-option label="Markdown 文档" value="python" />
            <el-option label="阅读理解" value="reading" />
          </el-select>
        </el-form-item>
        <el-form-item :label="form.type === 'python' ? '文档标题' : '题干'">
          <el-input v-model="form.stem" type="textarea" :rows="form.type === 'python' ? 1 : 4"
            :placeholder="form.type === 'python' ? '请输入文档标题' : form.type === 'reading' ? '请输入阅读理解总题干，例如 Read the passage and choose the best answer.' : '请输入题目内容'" />
        </el-form-item>
        <template v-if="form.type === 'python'">
          <el-form-item label="显示标签">
            <el-input v-model="form.typeLabel" maxlength="40" placeholder="默认显示 Markdown 文档" />
          </el-form-item>
          <el-form-item label="文档正文">
            <MarkdownDocument v-if="visible" v-model="form.markdown" :title="form.stem" :disabled="false"
              style="height: 56vh" @uploading="uploading = $event" />
          </el-form-item>
        </template>

        <template v-else-if="form.type === 'reading'">
          <el-form-item label="阅读原文">
            <el-input
              v-model="form.readingPassage"
              type="textarea"
              :rows="10"
              placeholder="请输入阅读理解原文，段落之间可用空行分隔"
            />
          </el-form-item>
          <el-form-item label="小题题干">
            <el-input
              v-model="form.readingQuestion"
              type="textarea"
              :rows="3"
              placeholder="请输入原文下方浮窗中的小题题干"
            />
          </el-form-item>
          <el-form-item label="选项">
            <div class="option-editor">
              <div v-for="(option,index) in form.options" :key="index" class="option-line">
                <el-input v-model="option.label" style="width:80px" placeholder="A" />
                <el-input v-model="option.content" placeholder="选项内容" />
                <el-button type="danger" @click="form.options.splice(index,1)">删除</el-button>
              </div>
              <el-button @click="addOption">添加选项</el-button>
            </div>
          </el-form-item>
          <el-form-item label="答案">
            <el-select v-model="form.answer" multiple :multiple-limit="1" style="width:100%" placeholder="请选择一个正确答案">
              <el-option v-for="o in form.options" :key="o.label" :label="o.label" :value="o.label" />
            </el-select>
          </el-form-item>
          <el-form-item label="解析"><el-input v-model="form.explanation" type="textarea" :rows="3" /></el-form-item>
        </template>

        <template v-else-if="form.type === 'fill'">
          <el-form-item label="填空答案">
            <FillAnswerEditor v-model:mode="form.fillMode" v-model:answer="form.fillAnswerValue" />
          </el-form-item>
          <el-form-item label="解析"><el-input v-model="form.explanation" type="textarea" :rows="3" /></el-form-item>
        </template>

        <template v-else>
          <el-form-item label="选项">
            <div class="option-editor">
              <div v-for="(option,index) in form.options" :key="index" class="option-line">
                <el-input v-model="option.label" style="width:80px" placeholder="A" />
                <el-input v-model="option.content" placeholder="选项内容" />
                <el-button type="danger" @click="form.options.splice(index,1)">删除</el-button>
              </div>
              <el-button @click="addOption">添加选项</el-button>
            </div>
          </el-form-item>
          <el-form-item label="答案"><el-select v-model="form.answer" multiple style="width:100%"><el-option v-for="o in form.options" :key="o.label" :label="o.label" :value="o.label" /></el-select></el-form-item>
          <el-form-item label="解析"><el-input v-model="form.explanation" type="textarea" :rows="3" /></el-form-item>
        </template>

        <el-form-item label="分值"><el-input-number v-model="form.score" :min="0" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="visible=false">取消</el-button><el-button type="primary" :disabled="uploading" @click="save">保存</el-button></template>
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus/es/components/message/index';
import { ElMessageBox } from 'element-plus/es/components/message-box/index';
import { api } from '../api/request';
import FillAnswerEditor from '../components/FillAnswerEditor.vue';
import { isMultiFillAnswer, normalizeFillAnswerPayload } from '../utils/fillAnswers';
import { documentBody, documentLabel } from '../components/workspace/types';
const MarkdownDocument = defineAsyncComponent(() => import('../components/workspace/MarkdownDocument.vue'));
const uploading = ref(false);
const rows=ref<any[]>([]), banks=ref<any[]>([]), visible=ref(false), bankId=ref(''), keyword=ref(''); const meta=reactive({page:1,pageSize:20,total:0});
const form=reactive<any>({id:'',bankId:'',type:'single',stem:'',score:0,answer:[],fillAnswerValue:[],fillMode:'single',explanation:'',options:[],markdown:'',typeLabel:'',readingPassage:'',readingQuestion:''});
async function loadBanks(){ banks.value=await api.get('/admin/banks'); }
async function load(){ const qs=new URLSearchParams({page:String(meta.page),pageSize:String(meta.pageSize)}); if(bankId.value) qs.set('bankId',bankId.value); if(keyword.value) qs.set('keyword',keyword.value); const data=await api.get<any>(`/admin/questions?${qs}`); rows.value=data.rows; Object.assign(meta,data.meta); }

function questionTypeLabel(type:string){ return ({single:'单选',multiple:'多选',judge:'判断',fill:'填空',python:'Markdown 文档',reading:'阅读理解'} as Record<string,string>)[type] || type || '题目'; }
function answerSummary(row:any){ if(row.type==='python') return '文档正文'; if(Array.isArray(row.answerJson) && row.answerJson.some((item:any)=>Array.isArray(item))) return row.answerJson.map((item:any)=>Array.isArray(item)?item.join(' / '):String(item)).join('；'); return Array.isArray(row.answerJson) ? row.answerJson.join('、') : ''; }
function applyJudgeOptions(){ form.options=[{label:'A',content:'正确'},{label:'B',content:'错误'}]; form.answer=form.answer.map((item:string)=>String(item).toLowerCase()==='true'||item==='正确'||item==='对'?'A':String(item).toLowerCase()==='false'||item==='错误'||item==='错'?'B':item).filter((item:string)=>item==='A'||item==='B').slice(0,1); }
function ensureChoiceOptions(){ if(!Array.isArray(form.options) || form.options.length===0) form.options=[{label:'A',content:''},{label:'B',content:''}]; }
function addOption(){ if(form.type==='judge') return applyJudgeOptions(); ensureChoiceOptions(); const label=String.fromCharCode(65+form.options.length); form.options.push({label,content:''}); }
function fillAnswerArray(){
  return normalizeFillAnswerPayload(form.fillAnswerValue, form.fillMode);
}
function openCreate(){ Object.assign(form,{id:'',bankId:bankId.value || banks.value[0]?.id || '',type:'single',stem:'',score:0,answer:[],fillAnswerValue:[],fillMode:'single',explanation:'',options:[{label:'A',content:''},{label:'B',content:''}],markdown:'',typeLabel:'',readingPassage:'',readingQuestion:''}); visible.value=true; }
function openEdit(row:any){ const answers=Array.isArray(row.answerJson)?row.answerJson:[]; const multiFill=isMultiFillAnswer(answers); const raw=row.rawJson && typeof row.rawJson==='object' ? row.rawJson : {}; Object.assign(form,{id:row.id,bankId:row.bankId,type:row.type,stem:row.stem,score:row.score,answer:answers,fillAnswerValue:row.type==='fill'?normalizeFillAnswerPayload(answers,multiFill?'multi':'single'):[],fillMode:multiFill?'multi':'single',explanation:row.explanation||'',options:(row.options||[]).map((o:any)=>({label:o.label,content:o.content})),markdown:row.type==='python'?documentBody({answerJson:answers}):'',typeLabel:documentLabel(row.typeLabel),readingPassage:row.type==='reading'?String(raw.readingPassage||''):'',readingQuestion:row.type==='reading'?String(raw.readingQuestion||''):''}); if(form.type==='judge') applyJudgeOptions(); visible.value=true; }
async function save(){
  if(!form.bankId) return ElMessage.warning('请选择题库');
  if(!String(form.stem||'').trim()) return ElMessage.warning(form.type==='python'?'请输入文档标题':'请输入题干');
  if(form.type==='python' && !String(form.markdown||'').trim()) return ElMessage.warning('请输入文档正文');
  if(form.type==='reading' && !String(form.readingPassage||'').trim()) return ElMessage.warning('请输入阅读理解原文');
  if(form.type==='reading' && !String(form.readingQuestion||'').trim()) return ElMessage.warning('请输入阅读理解小题题干');
  if(form.type==='reading' && (!Array.isArray(form.answer) || form.answer.length!==1)) return ElMessage.warning('请选择一个正确答案');
  if(form.type==='fill' && fillAnswerArray().length===0) return ElMessage.warning('请至少填写一个正确答案');
  const payload=form.type==='python'
    ? {bankId:form.bankId,type:form.type,stem:form.stem,score:form.score,answer:[form.markdown],typeLabel:documentLabel(form.typeLabel),explanation:form.explanation,options:[]}
    : form.type==='reading'
      ? {bankId:form.bankId,type:form.type,stem:form.stem,score:form.score,answer:form.answer.slice(0,1),explanation:form.explanation,options:form.options,readingPassage:form.readingPassage,readingQuestion:form.readingQuestion}
    : form.type==='fill'
      ? {bankId:form.bankId,type:form.type,stem:form.stem,score:form.score,answer:fillAnswerArray(),explanation:form.explanation,options:[]}
    : {bankId:form.bankId,type:form.type,stem:form.stem,score:form.score,answer:form.answer,explanation:form.explanation,options:form.options};
  form.id?await api.put(`/admin/questions/${form.id}`,payload):await api.post('/admin/questions',payload); ElMessage.success('已保存'); visible.value=false; load(); }
async function remove(id:string){ await ElMessageBox.confirm('确认删除这道题？','危险操作'); await api.delete(`/admin/questions/${id}`); ElMessage.success('已删除'); load(); }
watch(()=>form.type,(type)=>{ if(type==='judge') applyJudgeOptions(); if(type==='fill'){ form.options=[]; form.answer=[]; if(!form.fillMode) form.fillMode='single'; } if(type==='single'||type==='multiple'||type==='reading') ensureChoiceOptions(); if(type==='reading') form.answer=form.answer.slice(0,1); });
onMounted(async()=>{ await loadBanks(); await load(); });
</script>
