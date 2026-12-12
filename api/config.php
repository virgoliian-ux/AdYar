<?php
// تنظیمات ادیار
const DB_PATH = __DIR__ . '/../data/adyar.sqlite';
// آدرس پایه API ایتایار. باید با مستندات رسمی چک بشه
const EITAAYAR_BASE = 'https://eitaayar.ir/api';
// حالت توسعه: بدون اعتبارسنجی ایتا (در تولید حتماً false)
const DEV_MODE = true;

// ---- هوش مصنوعی (GapGPT، سازگار با OpenAI) ----
// کلید را در متغیر محیطی GAPGPT_API_KEY بگذار؛ هرگز داخل فرانت یا گیت نذار
define('AI_API_KEY', getenv('GAPGPT_API_KEY') ?: '');
const AI_BASE_URL = 'https://api.gapgpt.app/v1';
const AI_MODEL = 'gpt-4o-mini';      // مدل ارزان و سریع؛ در پنل گپ‌جی‌پی‌تی چک کن
const AI_DAILY_LIMIT = 15;           // سقف درخواست روزانه برای هر کاربر
