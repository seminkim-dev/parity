"""
Parity Configuration File
API keys and settings for PayFair and SpeakFair modules
"""

import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# Wolfram|Alpha API Key (loaded from environment variables)
WOLFRAM_API_KEY = os.getenv('WOLFRAM_API_KEY')

# Wolfram Language Cloud API for NLP (SpeakFair module) and PayFair salary queries
WOLFRAM_CLOUD_API_URL = os.getenv('WOLFRAM_CLOUD_API_URL')
WOLFRAM_CLOUD_API_KEY = os.getenv('WOLFRAM_CLOUD_API_KEY')

# Flask settings
DEBUG = True
HOST = '0.0.0.0'
PORT = 5001

# CORS settings (allow React frontend to connect from common dev hosts)
CORS_ORIGINS = [
	'http://localhost:3000',
	'http://127.0.0.1:3000',
	'http://localhost:5173',
	'http://127.0.0.1:5173'
]

# API rate limits (Wolfram free tier)
WOLFRAM_MONTHLY_LIMIT = 2000
WOLFRAM_DAILY_LIMIT = 100

# App metadata
APP_NAME = 'Parity'
VERSION = '1.0.0'
HACKATHON = 'RoseHack 2026'