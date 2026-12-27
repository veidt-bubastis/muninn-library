#!/usr/bin/env python3
"""Writes the iPhone Shortcut that sends whatever is shared to Muninn.

    python3 shortcut/make.py Muninn-unsigned.shortcut [ADDRESS]
    shortcuts sign --mode anyone --input Muninn-unsigned.shortcut --output Muninn.shortcut    # on a Mac

The link is saved first and the note is asked after, so closing the question never loses the link.
Everything the app shared goes to the server, which finds the link in it, and when there is none the notification
shows what arrived. No key is written in the file: Shortcuts asks for the address and the key when the Shortcut is
added. ADDRESS fills in the first answer, for a file made for one library.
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


def words(*parts):
    """A text made of plain strings and variables."""
    value, places = {"string": ""}, {}
    for part in parts:
        if isinstance(part, dict):
            places[f"{{{len(value['string'])}, 1}}"] = part
            part = GAP
        value["string"] += part
    if places:
        value["attachmentsByRange"] = places
    return {"Value": value, "WFSerializationType": "WFTextTokenString"}


def fields(**items):
    rows = [{"WFItemType": 0, "WFKey": words(k), "WFValue": v} for k, v in items.items()]
    return {"Value": {"WFDictionaryFieldValueItems": rows}, "WFSerializationType": "WFDictionaryFieldValue"}


def action(kind, name=None, **params):
    if name:
        params["UUID"] = ident(name)
    return {"WFWorkflowActionIdentifier": "is.workflow.actions." + kind, "WFWorkflowActionParameters": params}


def post(name, **body):
    return action("downloadurl", name, WFURL=words(HOME, "api/links"), WFHTTPMethod="POST", WFHTTPBodyType="JSON", ShowHeaders=True,
                  WFHTTPHeaders=fields(Authorization=words("Bearer ", KEY)), WFJSONValues=fields(**body))


def workflow(address=""):
    failed = ident("failed")
    # What was shared, as it came, and then the links Shortcuts finds in it, for a link that is not written out in the text.
    sent = words(SHARED, "\n", FOUND)
    actions = [
        action("gettext", "home", WFTextActionText=""),
        action("gettext", "key", WFTextActionText=""),
        action("detect.link", "found", WFInput=attach(SHARED)),
        post("reply", text=sent),
        action("getvalueforkey", "error", WFInput=attach(REPLY), WFDictionaryKey="error", WFGetDictionaryValueType="Value"),
        action("conditional", GroupingIdentifier=failed, WFControlFlowMode=0, WFCondition=100,  # 100: has any value
               WFInput={"Type": "Variable", "Variable": attach(ERROR)}),
        action("notification", WFNotificationActionTitle="Not saved in Muninn", WFNotificationActionBody=words(ERROR, " What arrived: ", SHARED),
               WFNotificationActionSound=False),
        action("exit"),
        action("conditional", GroupingIdentifier=failed, WFControlFlowMode=2),
        action("ask", "note", WFAskActionPrompt="Saved. Why is it worth keeping?", WFInputType="Text"),
        post("noted", text=sent, note=words(NOTE)),  # an empty note changes nothing on the server
    ]
    return {
        "WFWorkflowName": "Muninn",
        "WFWorkflowActions": actions,
        "WFWorkflowImportQuestions": [
            {"ActionIndex": i, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": filled, "Text": question}
            for i, (question, filled) in enumerate([
                ("Paste the address of your library, as it shows when you make a key. It ends with /", address),
                ("Paste the key you made in Muninn for this iPhone", "")])],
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
    if len(sys.argv) not in (2, 3):
        sys.exit("usage: make.py FILE [ADDRESS]")
    with open(sys.argv[1], "wb") as f:
        plistlib.dump(workflow(*sys.argv[2:]), f)
