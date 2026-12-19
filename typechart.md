# 🎯 属性相克表

<nav class="tool-links" aria-label="跑团工具"><a href="#/gm-screen">开团速查</a><a href="#/dice">快速掷骰</a><a href="#/09-moves?id=招式列表">招式查询</a></nav>

<div class="tc-bar">
  <div class="tool-switch" id="tcTabs" role="tablist" aria-label="属性工具"></div>
  <div class="tool-switch" id="tcUnits" role="group" aria-label="结算方式">
    <button type="button" data-unit="trpg" aria-pressed="true">TRPG 修正</button>
    <button type="button" data-unit="game" aria-pressed="false">游戏倍率</button>
  </div>
</div>

## 属性速查

<div class="type-studio" id="typeQuick">
  <div class="tc-caption"><b>选择一种属性</b><span>查看招式进攻与自身防守</span></div>
  <div id="tcGrid" class="tc-grid"></div>
  <div id="tcRelations" aria-live="polite"></div>
</div>

## 属性组合相克

<div class="type-studio" id="typeDual">
  <div class="tc-caption"><b>防守方</b><button id="tdReset" type="button">清空</button></div>
  <div class="td-slots">
    <button class="td-slot" type="button" data-slot="0">属性一</button>
    <button id="tdSwap" type="button" aria-label="交换前两个属性">⇄</button>
    <button class="td-slot" type="button" data-slot="1">属性二</button>
    <button class="td-slot" type="button" data-slot="2" hidden>属性三</button>
    <label><input id="tdThird" type="checkbox">第三属性</label>
  </div>
  <div id="tdPicker" class="tc-grid"></div>
  <div class="td-attack"><label for="tdAttack">进攻招式</label><select id="tdAttack"></select></div>
  <div id="tdResult" role="status" aria-live="polite"></div>
  <div class="tc-note">依次选择防守属性，再点一次可取消。森林咒术或万圣夜可追加第三属性。</div>
</div>

## 队伍弱点补盲图

<div class="type-studio" id="teamChart">
  <div class="tc-caption"><b>我的队伍</b><span id="tmSaved"></span></div>
  <div id="tmList"></div>
  <div class="tm-actions"><button id="tmAdd" type="button">＋ 添加一只</button><button id="tmImport" type="button">从角色卡读取</button></div>
  <div id="tmNotice" role="status"></div>
  <div id="tmResult" aria-live="polite"></div>
</div>

<div class="tc-foot"><span id="tcRule"></span> <a href="#/04-pokemon-battles?id=伤害类型">查看伤害规则</a></div>
