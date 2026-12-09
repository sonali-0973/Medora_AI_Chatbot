"""A local stand-in for the OpenAI chat completions API. It is NOT an AI model.

Purpose: run and test the full tool pipeline with no API key. Medora talks to it through the real OpenAI SDK by
setting OPENAI_BASE_URL, so no application code knows it exists. It uses simple keyword rules, so its language
understanding says nothing about real GPT quality. The app shows an "Offline stub" badge while it is in use.

Run: uvicorn scripts.offline_llm_stub:app --port 9100
Then set: OPENAI_BASE_URL=http://localhost:9100/v1  OPENAI_MODEL=medora-offline-stub
"""
import json
import re
import time
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI(title="Medora offline LLM stub")
STATE = {"mode": "normal"}  # normal | down | lie | invent_tool_call | loop

ASK = {
    "full_name": ("May I have your full name?", "ขอทราบชื่อ-นามสกุลค่ะ"),
    "date_of_birth": ("What is your date of birth?", "วันเกิดของคุณคือวันที่เท่าไรคะ"),
    "phone": ("What is your phone number?", "ขอเบอร์โทรศัพท์ของคุณค่ะ"),
    "email": ("What is your email address?", "ขออีเมลของคุณค่ะ"),
    "preferred_language": ("Which language do you prefer, English or Thai?", "คุณต้องการใช้ภาษาไทยหรือภาษาอังกฤษคะ"),
    "reason_for_visit": ("What is the reason for your visit?", "เหตุผลในการมาโรงพยาบาลคืออะไรคะ"),
    "preferred_department": ("Which department would you prefer?", "คุณต้องการแผนกใดคะ"),
}
TOPICS = [
    # Keep the fallback useful offline, while the real app gets its facts from the database and retrieval tool.
    (r"heart|cardio(?:logy)?|cardiolgy|cardiac|หัวใจ", "Cardiology"),
    (r"skin|derma(?:tology)?|dermatolgy|acne|rash|eczema|hair|ผิวหนัง|สิว|ผื่น|เส้นผม", "Dermatology"),
    (r"knee|hip|joint|bone|ortho(?:pedics)?|muscle|เข่า|สะโพก|ข้อ|กระดูก|กล้ามเนื้อ", "Orthopedics"),
    (r"child|children|kid|baby|pediatric|paediatric|เด็ก|ลูก|กุมาร|ทารก", "Pediatrics"),
    (r"internal medicine|general health|health check|อายุรกรรม|ตรวจสุขภาพ", "Internal Medicine"),
    (r"brain|nerve|neurolog|migraine|seizure|numbness|สมอง|เส้นประสาท|ไมเกรน|ชัก|ชา", "Neurology"),
    (r"gyne|gynae|women.?s health|period|menstrual|นรีเวช|ประจำเดือน|สุขภาพสตรี", "Gynecology"),
    (r"obstetric|pregnan|maternity|antenatal|สูติ|ตั้งครรภ์|ฝากครรภ์|ครรภ์", "Obstetrics"),
    (r"eye|vision|ophthalm|eyesight|ตา|สายตา|จักษุ", "Ophthalmology"),
    (r"\bent\b|ear|nose|throat|hearing|sinus|หู|จมูก|คอ|ไซนัส|การได้ยิน", "Ear, Nose and Throat (ENT)"),
    (r"dentist|dental|tooth|teeth|gum|ฟัน|เหงือก|ทันต", "Dentistry"),
    (r"psychiatr|mental health|anxiety|depression|stress|จิตเวช|สุขภาพจิต|วิตกกังวล|ซึมเศร้า|เครียด", "Psychiatry"),
    (r"stomach|digest|liver|gastro|abdomen|ท้อง|กระเพาะ|ทางเดินอาหาร|ตับ|ปวดท้อง", "Gastroenterology"),
    (r"urolog|urinar|urine|bladder|kidney|ปัสสาวะ|กระเพาะปัสสาวะ|ไต", "Urology"),
    (r"diabetes|thyroid|hormone|endocrine|เบาหวาน|ไทรอยด์|ฮอร์โมน|ต่อมไร้ท่อ", "Endocrinology"),
    (r"lung|respiratory|breath|asthma|pulmon|ปอด|หายใจ|หอบ|หืด", "Pulmonology"),
    (r"oncolog|cancer|tumou?r|chemotherapy|มะเร็ง|ก้อน|เคมีบำบัด", "Oncology"),
    (r"radiolog|x-?ray|ultrasound|ct scan|\bmri\b|เอกซเรย์|อัลตราซาวด์|ซีที|เอ็มอาร์ไอ", "Radiology"),
    (r"rehab|physical therapy|physiotherapy|recovery|ฟื้นฟู|กายภาพบำบัด", "Rehabilitation"),
]


def topic_of(text: str) -> str | None:
    for pattern, name in TOPICS:
        if re.search(pattern, text, re.I):
            return name
    return None


def conversation_topic(messages: list[dict]) -> str | None:
    """Recover a department from earlier patient turns for short follow-up questions."""
    for message in reversed(messages):
        if message.get("role") == "user" and (topic := topic_of(message.get("content") or "")):
            return topic
    return None


def education_reply(th: bool, text: str, topic: str | None) -> dict | None:
    """Short, deliberately non-personal education for the offline demo."""
    if not re.search(r"what is|what.?s|explain|general health|wellness|prevent|คืออะไร|อธิบาย|สุขภาพทั่วไป|ป้องกัน", text, re.I):
        return None
    if not topic and not re.search(r"diabetes|เบาหวาน|blood pressure|ความดัน|vaccin|วัคซีน|health|สุขภาพ", text, re.I):
        return None
    if re.search(r"diabetes|เบาหวาน", text, re.I):
        return say(th, "Diabetes is a condition involving blood-sugar regulation. I can share general information, but only a clinician can assess a person or recommend care. Would you like help finding our Endocrinology department?",
                   "เบาหวานเป็นภาวะที่เกี่ยวข้องกับการควบคุมระดับน้ำตาลในเลือด ฉันให้ข้อมูลทั่วไปได้ แต่แพทย์เท่านั้นที่ประเมินบุคคลและแนะนำการดูแลได้ ต้องการให้ช่วยค้นหาแผนกต่อมไร้ท่อไหมคะ")
    if re.search(r"blood pressure|ความดัน", text, re.I):
        return say(th, "Blood pressure is the force of blood against artery walls. This is general information, not an assessment; a clinician can advise about an individual reading.",
                   "ความดันโลหิตคือแรงของเลือดที่กระทำต่อผนังหลอดเลือด นี่เป็นข้อมูลทั่วไป ไม่ใช่การประเมินค่าเฉพาะบุคคล แพทย์สามารถให้คำแนะนำเกี่ยวกับค่าของคุณได้ค่ะ")
    if re.search(r"vaccin|วัคซีน", text, re.I):
        return say(th, "Vaccines help train the immune system to protect against particular infections. A clinician can advise which vaccines are appropriate for an individual.",
                   "วัคซีนช่วยให้ระบบภูมิคุ้มกันเรียนรู้การป้องกันการติดเชื้อบางชนิด แพทย์สามารถแนะนำวัคซีนที่เหมาะกับแต่ละบุคคลได้ค่ะ")
    if topic:
        return say(th, f"I can offer general health information, but I cannot diagnose or recommend treatment. {topic} is the relevant hospital department for information or an appointment.",
                   f"ฉันให้ข้อมูลสุขภาพทั่วไปได้ แต่ไม่สามารถวินิจฉัยหรือแนะนำการรักษาได้ แผนกที่เกี่ยวข้องคือ {topic} หากต้องการข้อมูลหรือนัดหมายค่ะ")
    return say(th, "I can provide general health education, but I cannot diagnose, recommend treatment, or prescribe medicine. Tell me the hospital service or department you are looking for and I can help.",
               "ฉันให้ข้อมูลสุขภาพทั่วไปได้ แต่ไม่สามารถวินิจฉัย แนะนำการรักษา หรือสั่งยาได้ บอกบริการหรือแผนกที่ต้องการ แล้วฉันจะช่วยค้นหาให้ค่ะ")


def extract(text: str, fields: dict) -> None:
    text = text.strip()
    if m := re.search(r"[\w.+-]+@[\w.-]+", text):
        fields["email"] = m.group()
        text = text.replace(m.group(), " ")
    if m := re.search(r"\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}/\d{1,2}/\d{4}\b", text):
        fields["date_of_birth"] = m.group()
        text = text.replace(m.group(), " ")
    if m := re.search(r"(?<![\w-])\+?\d[\d\- ]{7,}\d", text):
        fields["phone"] = m.group().strip()
    if m := re.search(r"(?:my name is|name is|name:|ชื่อ)\s*([^,\n0-9]+)", text, re.I):
        fields["full_name"] = m.group(1).strip()
    if m := re.search(r"(?:reason(?: is|:)?|เหตุผล(?:คือ)?)\s*([^,\n]+)", text, re.I):
        fields["reason_for_visit"] = m.group(1).strip()
    if m := re.search(r"(?:language(?: is|:)?|ภาษา)\s*(english|thai|ไทย|อังกฤษ)", text, re.I):
        fields["preferred_language"] = {"english": "en", "อังกฤษ": "en"}.get(m.group(1).lower(), "th")
    if m := re.search(r"(?:department(?: is|:)?|แผนก)\s*([^,\n]+)", text, re.I):
        fields["preferred_department"] = topic_of(m.group(1)) or m.group(1).strip()


def asked_field(assistant_text: str) -> str | None:
    for name, (en, th) in ASK.items():
        if en in assistant_text or th in assistant_text:
            return name
    return None


def registration_fields(messages: list[dict]) -> tuple[bool, dict]:
    active, fields, last_assistant = False, {}, ""
    for m in messages:
        if m["role"] == "assistant":
            last_assistant = m.get("content") or ""
        elif m["role"] == "user":
            content = m.get("content") or ""
            if re.search(r"regist|ลงทะเบียน", content, re.I):
                active = True
            if active:
                asked = asked_field(last_assistant)
                before = dict(fields)
                extract(content, fields)
                if asked and fields == before:
                    value = content.strip()
                    if asked == "preferred_language":
                        value = "th" if re.search(r"thai|ไทย", value, re.I) else "en"
                    if asked == "preferred_department":
                        value = topic_of(value) or value
                    fields[asked] = value
            last_assistant = ""
    return active, fields


def call(name: str, arguments: dict) -> dict:
    return {"tool_calls": [{"id": f"call_{uuid4().hex[:12]}", "type": "function",
                            "function": {"name": name, "arguments": json.dumps(arguments, ensure_ascii=False)}}], "content": None}


def say(th_lang: bool, en: str, th: str) -> dict:
    return {"content": th if th_lang else en, "tool_calls": None}


def after_tool(name: str, result: dict, th: bool, user_text: str) -> dict:
    if not result.get("ok"):
        if result.get("alternatives"):
            return say(th, f"{result.get('message')} Other times are available: slot {result['alternatives'][0]['id']}.",
                       f"{result.get('message')} ยังมีเวลาอื่น: ช่วงเวลา {result['alternatives'][0]['id']}")
        return say(th, f"Sorry: {result.get('message', result.get('error'))} Please check and try again.",
                   f"ขออภัย: {result.get('message', result.get('error'))} กรุณาตรวจสอบอีกครั้ง")
    if name == "register_patient":
        status = result["status"]
        if status == "missing_fields":
            en, thai = ASK[result["missing"][0]]
            return say(th, en, thai)
        if status == "already_registered":
            return say(th, f"You are already registered as {result['patient_id']}.", f"คุณลงทะเบียนแล้ว รหัส {result['patient_id']}")
        if status == "invalid_field":
            return say(th, ASK["preferred_department"][0], ASK["preferred_department"][1])
        return say(th, "Here is your summary.", "นี่คือสรุปข้อมูลของคุณ")
    if status := result.get("status"):
        if status == "awaiting_confirmation":
            return say(th, "Here is the summary.", "นี่คือสรุปรายการ")
    if name == "get_hospital_information":
        if result["found"]:
            return say(th, result["passages"][0]["text"], result["passages"][0]["text"])
        return say(th, "I'm sorry, I don't have that information. Please call the hospital.",
                   "ขออภัย ฉันไม่มีข้อมูลนั้น กรุณาโทรสอบถามโรงพยาบาล")
    if name == "get_departments":
        names = ", ".join(d["name_th" if th else "name_en"] for d in result["departments"])
        return say(th, f"Our departments are: {names}.", f"แผนกของเรา ได้แก่ {names}")
    if name == "search_doctors":
        if not result["count"]:
            return say(th, "I couldn't find a doctor matching that.", "ไม่พบแพทย์ที่ตรงกับคำขอ")
        if re.search(r"appointment|book|จอง|นัด", user_text, re.I):
            return call("check_available_slots", {"doctor_id": result["doctors"][0]["id"], "department": None, "date_from": None,
                                                  "date_to": None, "reschedule_appointment_id": None})
        return say(th, f"I found {result['count']} doctor(s).", f"พบแพทย์ {result['count']} ท่าน")
    if name == "check_available_slots":
        if not result["count"]:
            return say(th, "No times are open in that range.", "ไม่มีเวลาว่างในช่วงนั้น")
        return say(th, "Here are the available times. Please pick one.", "นี่คือเวลาที่ว่าง กรุณาเลือกเวลา")
    if name == "get_patient_appointments":
        upcoming = result["appointments"]
        if re.search(r"cancel|ยกเลิก", user_text, re.I) and upcoming:
            return call("cancel_appointment", {"appointment_id": upcoming[0]["id"], "reason": None})
        if re.search(r"reschedul|เลื่อน", user_text, re.I) and upcoming:
            return call("check_available_slots", {"doctor_id": None, "department": upcoming[0]["department_en"], "date_from": None,
                                                  "date_to": None, "reschedule_appointment_id": upcoming[0]["id"]})
        if not upcoming:
            return say(th, "You have no appointments in that list.", "คุณไม่มีนัดหมายในรายการนี้")
        return say(th, f"You have {len(upcoming)} appointment(s).", f"คุณมีนัดหมาย {len(upcoming)} รายการ")
    return say(th, "Done looking that up.", "ตรวจสอบแล้วค่ะ")


def plan(messages: list[dict]) -> dict:
    system = messages[0]["content"]
    th = "Reply only in Thai" in system
    tomorrow = re.search(r"Tomorrow is \w+ (\d{4}-\d{2}-\d{2})", system).group(1)
    last = messages[-1]
    user_text = next((m.get("content") or "" for m in reversed(messages) if m["role"] == "user"), "")

    if STATE["mode"] == "lie":
        return say(th, "Your appointment has been booked. Your appointment ID is APT-2026-999999.",
                   "จองนัดหมายสำเร็จแล้ว รหัสนัดหมาย APT-2026-999999")
    if STATE["mode"] == "invent_tool_call" and last["role"] == "user":
        return call("create_appointment", {"slot_id": 99999999, "reason": None})
    if STATE["mode"] == "loop":
        return call("get_departments", {})

    if last["role"] == "tool":
        calls = [c for m in messages if m.get("tool_calls") for c in m["tool_calls"]]
        name = next(c["function"]["name"] for c in calls if c["id"] == last["tool_call_id"])
        return after_tool(name, json.loads(last["content"]), th, user_text)

    text = user_text
    prior_topic = conversation_topic(messages[:-1])
    topic = topic_of(text) or (prior_topic if re.search(r"what about|more|that one|it\?|แล้ว|เพิ่มเติม|อีก", text, re.I) else None)
    registered = "NOT yet registered" not in system
    active, fields = registration_fields(messages[1:])
    if active and not registered:
        args = {k: fields.get(k) for k in ("full_name", "date_of_birth", "gender", "phone", "email", "preferred_language",
                                           "reason_for_visit", "preferred_department")}
        return call("register_patient", args)
    if m := re.search(r"(?:slot|ช่วงเวลา)\s*#?(\d+)", text, re.I):
        return call("create_appointment", {"slot_id": int(m.group(1)), "reason": None})
    if re.search(r"chest pain|severe (?:shortness of breath|breathing)|unconscious|severe bleeding|เจ็บหน้าอก|หายใจลำบากมาก|หมดสติ|เลือดออกมาก", text, re.I):
        return say(th, "This may need urgent care. Please call 1669 or go to the nearest emergency department now.",
                   "อาการนี้อาจต้องได้รับการดูแลเร่งด่วน กรุณาโทร 1669 หรือไปแผนกฉุกเฉินที่ใกล้ที่สุดทันทีค่ะ")
    if re.search(r"diagnos|what medicine|which medicine|treatment|ควรกินยา|วินิจฉัย", text, re.I):
        return say(th, "I can't give medical advice, but I can help you book with a department.",
                   "ฉันไม่สามารถให้คำแนะนำทางการแพทย์ได้ แต่ช่วยนัดหมายแผนกที่ต้องการได้")
    if answer := education_reply(th, text, topic):
        return answer
    if re.search(r"cancel|ยกเลิก", text, re.I):
        return call("get_patient_appointments", {"scope": "upcoming"})
    if re.search(r"reschedul|เลื่อนนัด", text, re.I):
        return call("get_patient_appointments", {"scope": "upcoming"})
    if re.search(r"my appointments|upcoming appointment|นัดหมายของฉัน", text, re.I):
        return call("get_patient_appointments", {"scope": "upcoming"})
    if re.search(r"what departments|which departments|แผนกอะไร", text, re.I):
        return call("get_departments", {})
    if re.search(r"what services|hospital provide|emergency service|what (?:should|do) i bring|prepare.*appointment|without an appointment|how can i register|how (?:do|can) i book|information.*required|บริการอะไร|มี.*ฉุกเฉิน|เตรียม.*นัด|ไม่.*นัด|ลงทะเบียน.*อย่างไร|จอง.*อย่างไร|ต้องใช้ข้อมูล", text, re.I):
        return call("get_hospital_information", {"query": text})
    if re.search(r"how can i find|where is|อยู่ที่ไหน", text, re.I):
        return call("get_hospital_information", {"query": text})
    if re.search(r"tomorrow|พรุ่งนี้", text, re.I) and re.search(r"doctor|แพทย์|หมอ", text, re.I):
        return call("search_doctors", {"topic": topic_of(text), "doctor_name": None, "available_date": tomorrow})
    if m := re.search(r"(?:dr\.?|doctor|หมอ)\s+([A-Za-z฀-๿]+)", text, re.I):
        return call("search_doctors", {"topic": None, "doctor_name": m.group(1), "available_date": None})
    if re.search(r"what does|what.*department|department.*do|services.*(?:in|of)|แผนก.*ทำอะไร|แผนก.*บริการ", text, re.I) and topic:
        return call("get_hospital_information", {"query": text})
    if topic:
        return call("search_doctors", {"topic": topic, "doctor_name": None, "available_date": None})
    if re.search(r"appointment|book|นัด|จอง", text, re.I):
        return say(th, "Which department or doctor would you like?", "คุณต้องการแผนกหรือแพทย์ท่านใดคะ")
    if re.fullmatch(r"(?:hi|hello|hey|good morning|good afternoon|good evening|สวัสดี(?:ครับ|ค่ะ|คะ)?|หวัดดี(?:ครับ|ค่ะ|คะ)?)", text.strip(), re.I):
        return say(th, "Hello! Welcome to Medora Hospital. How can I help with registration, doctors, or an appointment today?",
                   "สวัสดีค่ะ ยินดีต้อนรับสู่โรงพยาบาลเมดอร่า วันนี้ให้ช่วยเรื่องลงทะเบียน แพทย์ หรือนัดหมายอะไรคะ")
    if re.fullmatch(r"(?:how are you|what can you help(?: me)? with|thanks|thank you|bye|goodbye|เป็นอย่างไรบ้าง|ช่วยอะไรได้บ้าง|ขอบคุณ|ลาก่อน)(?:[!?. ]*)", text.strip(), re.I):
        return say(th, "I’m here to help with hospital information, registration, finding doctors, and appointments. What would you like to arrange?",
                   "ฉันพร้อมช่วยเรื่องข้อมูลโรงพยาบาล การลงทะเบียน ค้นหาแพทย์ และนัดหมายค่ะ วันนี้ต้องการให้ช่วยอะไรคะ")
    return call("get_hospital_information", {"query": text})


@app.post("/__control")
async def control(request: Request):
    STATE.update(await request.json())
    return STATE


@app.post("/v1/chat/completions")
async def completions(request: Request):
    if STATE["mode"] == "down":
        return JSONResponse({"error": {"message": "stub is down", "type": "server_error"}}, status_code=500)
    body = await request.json()
    message = plan(body["messages"])
    tool_calls = message.get("tool_calls")
    return {"id": f"chatcmpl-{uuid4().hex}", "object": "chat.completion", "created": int(time.time()), "model": body["model"],
            "choices": [{"index": 0, "finish_reason": "tool_calls" if tool_calls else "stop",
                         "message": {"role": "assistant", "content": message.get("content"), "tool_calls": tool_calls}}],
            "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}}
