"""Convert the supplied CollegeAssist multilingual QA workbook to runtime JSON.

Uses only Python's standard library so importing the curated workbook does not
add a backend package dependency. The workbook remains in app/data as source.
"""
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS = {"m": MAIN}


def cell_text(cell):
    inline = cell.find("m:is/m:t", NS)
    if inline is not None:
        return inline.text or ""
    value = cell.find("m:v", NS)
    return value.text if value is not None else ""


def column_index(reference):
    letters = re.match(r"[A-Z]+", reference).group()
    number = 0
    for letter in letters:
        number = number * 26 + ord(letter) - 64
    return number - 1


def convert(source, destination):
    with zipfile.ZipFile(source) as workbook:
        root = ET.fromstring(workbook.read("xl/worksheets/sheet1.xml"))
    rows = root.findall("m:sheetData/m:row", NS)
    headers = [cell_text(cell) for cell in rows[0].findall("m:c", NS)]
    records = []
    for row in rows[1:]:
        values = [""] * len(headers)
        for cell in row.findall("m:c", NS):
            index = column_index(cell.attrib["r"])
            if index < len(values):
                values[index] = cell_text(cell)
        record = {header: value for header, value in zip(headers, values)}
        if record.get("Question_English"):
            records.append(record)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    return len(records)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python import_qa_workbook.py INPUT.xlsx OUTPUT.json")
    print(f"Imported {convert(Path(sys.argv[1]), Path(sys.argv[2]))} QA rows")
