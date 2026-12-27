#!/usr/bin/env python3
"""Writes the iPhone Shortcut that sends whatever is shared to Muninn.

    python3 shortcut/make.py Muninn-unsigned.shortcut
    shortcuts sign --mode anyone --input Muninn-unsigned.shortcut --output Muninn.shortcut    # on a Mac

The link is saved first and the note is asked after, so closing the question never loses the link.
No address and no key are written in the file: Shortcuts asks for both when the Shortcut is added.
"""
import plistlib
import sys
import uuid

GAP = "\ufffc"  # where Shortcuts puts a variable inside a text


def ident(name):
    return str(uuid.uuid5(uuid.NAMESPACE_DNS, "muninn." + name)).upper()


def output(name, label):
    return {"Type": "ActionOutput", "OutputUUID": ident(name), "OutputName": label}


SHARED = {"Type": "ExtensionInput"}
HOME, KEY, FOUND = output("home", "Text"), output("key", "Text"), output("found", "URLs")
REPLY, ERROR = output("reply", "Contents of URL"), output("error", "Dictionary Value")
NOTE = output("note", "Provided Input")


def attach(var):
    return {"Value": var, "WFSerializationType": "WFTextTokenAttachment"}


def words(before, var=None, after=""):
    value = {"string": before + (GAP if var else "") + after}
    if var:
        value["attachmentsByRange"] = {f"{{{len(before)}, 1}}": var}
    return {"Value": value, "WFSerializationType": "WFTextTokenString"}


def fields(**items):
    rows = [{"WFItemType": 0, "WFKey": words(k), "WFValue": v} for k, v in items.items()]
    return {"Value": {"WFDictionaryFieldValueItems": rows}, "WFSerializationType": "WFDictionaryFieldValue"}


def action(kind, name=None, **params):
    if name:
        params["UUID"] = ident(name)
    return {"WFWorkflowActionIdentifier": "is.workflow.actions." + kind, "WFWorkflowActionParameters": params}


def post(name, **body):
    return action("downloadurl", name, WFURL=words("", HOME, "api/links"), WFHTTPMethod="POST", WFHTTPBodyType="JSON", ShowHeaders=True,
                  WFHTTPHeaders=fields(Authorization=words("Bearer ", KEY)), WFJSONValues=fields(**body))


def workflow():
    failed = ident("failed")
    actions = [
        action("gettext", "home", WFTextActionText=""),
        action("gettext", "key", WFTextActionText=""),
        action("detect.link", "found", WFInput=attach(SHARED)),
        post("reply", text=words("", FOUND)),
        action("getvalueforkey", "error", WFInput=attach(REPLY), WFDictionaryKey="error", WFGetDictionaryValueType="Value"),
        action("conditional", GroupingIdentifier=failed, WFControlFlowMode=0, WFCondition=100,  # 100: has any value
               WFInput={"Type": "Variable", "Variable": attach(ERROR)}),
        action("notification", WFNotificationActionTitle="Not saved in Muninn", WFNotificationActionBody=words("", ERROR),
               WFNotificationActionSound=False),
        action("exit"),
        action("conditional", GroupingIdentifier=failed, WFControlFlowMode=2),
        action("ask", "note", WFAskActionPrompt="Saved. Why is it worth keeping?", WFInputType="Text"),
        post("noted", text=words("", FOUND), note=words("", NOTE)),  # an empty note changes nothing on the server
    ]
    return {
        "WFWorkflowName": "Muninn",
        "WFWorkflowActions": actions,
        "WFWorkflowImportQuestions": [
            {"ActionIndex": i, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "", "Text": question}
            for i, question in enumerate(["Paste the address of your library, as it shows when you make a key. It ends with /",
                                          "Paste the key you made in Muninn for this iPhone"])],
        "WFWorkflowTypes": ["ActionExtension"],
        "WFWorkflowInputContentItemClasses": ["WFURLContentItem", "WFStringContentItem", "WFRichTextContentItem"],
        "WFWorkflowOutputContentItemClasses": [],
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowNoInputBehavior": {"Name": "WFWorkflowNoInputBehaviorGetClipboard", "Parameters": {}},
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": 463140863, "WFWorkflowIconGlyphNumber": 59511},
        "WFWorkflowClientVersion": "2605.0.5",
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFQuickActionSurfaces": [],
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: make.py FILE")
    with open(sys.argv[1], "wb") as f:
        plistlib.dump(workflow(), f)
