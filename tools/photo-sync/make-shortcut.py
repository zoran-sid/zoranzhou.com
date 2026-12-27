"""Generate an unsigned iPhone shortcut. The upload credential is supplied only on import."""
from pathlib import Path
import plistlib
import sys
from uuid import uuid4

URL = "https://zoranzhou.com/api/photography"
ALBUM = "Photography · 摄影作品"
actions = []


def uid():
    return str(uuid4()).upper()


def action(kind, **params):
    ident = uid()
    actions.append(dict(WFWorkflowActionIdentifier="is.workflow.actions." + kind,
                        WFWorkflowActionParameters=dict(UUID=ident, **params)))
    return ident


def typed(kind, value):
    return dict(WFSerializationType=kind, Value=value)


def output(ident, name):
    return dict(Type="ActionOutput", OutputUUID=ident, OutputName=name)


def ref(value):
    return typed("WFTextTokenAttachment", value)


def text(prefix, var=None):
    value = dict(string=prefix)
    if var:
        value["attachmentsByRange"] = {"{%d, 1}" % (len(prefix.encode("utf-16-le")) // 2): var}
        value["string"] += "\ufffc"
    return typed("WFTextTokenString", value)


def headers(photo=None):
    items = {"Authorization": text("Bearer ", key)}
    if photo:
        items.update({"Content-Type": text("image/jpeg"), "X-Photo-ID": text("", photo)})
    return typed("WFDictionaryFieldValue", dict(WFDictionaryFieldValueItems=[
        dict(WFItemType=0, WFKey=text(k), WFValue=v) for k, v in items.items()]))


def begin(var, condition, test):
    field = "WFNumberValue" if isinstance(test, int) else "WFConditionalActionString"
    group = uid()
    action("conditional", GroupingIdentifier=group, WFControlFlowMode=0,
           WFInput=dict(Type="Variable", Variable=ref(var)), WFCondition=condition,
           **{field:test})
    return group


def end(group):
    action("conditional", GroupingIdentifier=group, WFControlFlowMode=2)


def stop(message):
    action("alert", WFAlertActionTitle="摄影同步已暂停",
           WFAlertActionMessage=text(message), WFAlertActionCancelButtonShown=False)
    action("exit")


key = output(action("gettext", WFTextActionText=""), "Text")
action("comment", WFCommentActionText="只发布「" + ALBUM + "」。首次运行前，务必核对下方的相簿筛选。发布码仅供自己使用，切勿分享已配置的快捷指令。")
known = output(action("downloadurl", WFURL=URL + "?known=1", WFHTTPMethod="GET",
                      WFHTTPHeaders=headers()), "Contents of URL")
state = output(action("gettext", WFTextActionText=text("", known)), "Text")
bad = begin(state, 999, "ready")
stop("未连接到博客。请检查网络和第一步的发布码。")
end(bad)

def condition(prop, values, operator=4):
    return dict(Property=prop, Operator=operator, Removable=True, Values=dict(Unit=4, **values))


filters = [
    condition("Album", dict(String=ALBUM, Enumeration=typed("WFStringSubstitutableState", ALBUM))),
    condition("Media Type", dict(Enumeration=typed("WFStringSubstitutableState", "Video")), 5),
    condition("Is Hidden", dict(Bool=False)),
]
photos = output(action("filter.photos", WFContentItemFilter=typed("WFContentPredicateTableTemplate", dict(
    WFActionParameterFilterPrefix=1, WFContentPredicateBoundedDate=False,
    WFActionParameterFilterTemplates=filters)), WFContentItemSortProperty="Date Taken",
    WFContentItemSortOrder="Latest First", WFContentItemLimitEnabled=False), "Photos")
count = output(action("count", WFCountType="Items", Input=ref(photos)), "Count")
first = begin(state, 4, "ready")
wrong = begin(count, 2, 1)
stop("首次同步只允许一张。请检查相簿筛选，并在专用相簿里只放一张愿意公开的作品。")
end(wrong)
empty = begin(count, 0, 1)
stop("没有找到照片。请确认「" + ALBUM + "」相簿已选中，且有一张愿意公开的照片。")
end(empty)
action("previewdocument", WFInput=ref(photos))
action("alert", WFAlertActionTitle="发布这张照片？", WFAlertActionMessage=text(
    "确认后，这张照片将公开展示在 zoranzhou.com。今后放入指定相簿的照片会自动公开。"),
    WFAlertActionCancelButtonShown=True)
end(first)
group = uid()
action("repeat.each", GroupingIdentifier=group, WFControlFlowMode=0, WFInput=ref(photos))
item = dict(Type="Variable", VariableName="Repeat Item")
photo_id = output(action("hash", WFHashType="SHA256", WFInput=ref(item)), "Hash")
new = begin(state, 999, text("", photo_id))
resized = output(action("image.resize", WFImage=ref(item), WFImageResizeKey="Longest Edge",
                        WFImageResizeLength=2560), "Resized Image")
jpeg = output(action("image.convert", WFInput=ref(resized), WFImageFormat="JPEG",
                     WFImageCompressionQuality=0.90, WFImagePreserveMetadata=False), "Converted Image")
result = output(action("downloadurl", WFURL=URL, WFHTTPMethod="POST",
                       WFHTTPHeaders=headers(photo_id), WFHTTPBodyType="File",
                       WFRequestVariable=text("", jpeg)), "Contents of URL")
status = output(action("gettext", WFTextActionText=text("", result)), "Text")
ok = begin(status, 4, "published")
action("notification", WFNotificationActionTitle=text("摄影作品已发布"),
       WFNotificationActionBody=text("已更新中英文摄影墙。"), WFNotificationActionSound=False)
end(ok)
failed = begin(status, 5, "published")
unknown = begin(status, 5, "existing")
stop("上传未完成。请稍后重新运行，已同步的作品会自动跳过。")
end(unknown)
end(failed)
end(new)
action("nothing")
action("repeat.each", GroupingIdentifier=group, WFControlFlowMode=2)
action("nothing")
workflow = dict(WFWorkflowName="同步摄影作品", WFWorkflowClientVersion="2700.0.4",
                WFWorkflowMinimumClientVersion=900, WFWorkflowMinimumClientVersionString="900",
                WFWorkflowIcon=dict(WFWorkflowIconGlyphNumber=61440, WFWorkflowIconStartColor=431817727),
                WFWorkflowActions=actions, WFWorkflowTypes=[], WFWorkflowInputContentItemClasses=[],
                WFWorkflowOutputContentItemClasses=[], WFWorkflowHasOutputFallback=False,
                WFWorkflowImportQuestions=[dict(ActionIndex=0, Category="Parameter",
                    ParameterKey="WFTextActionText", DefaultValue="",
                    Text="请粘贴私人发布码（来自 iCloud 云盘中的「摄影发布码.txt」）。")])
Path(sys.argv[1]).write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
