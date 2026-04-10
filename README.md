# 🔐 FaceTrust AI  
### Emotion-Aware, Anti-Deepfake Biometric Payment System  

FastAPI • React • DeepFace • TensorFlow  

---

## 📌 Overview  
FaceTrust AI is an AI-powered biometric payment verification system that secures transactions using multiple layers of authentication.

It combines:
- Face Recognition  
- Liveness Detection  
- Deepfake Detection  
- Emotion Analysis  

---

## 🛠️ Tech Stack  

| Layer     | Technology |
|----------|-----------|
| Frontend | React, TailwindCSS |
| Backend  | FastAPI, Python |
| AI/ML    | TensorFlow, DeepFace, OpenCV |
| DevOps   | Docker |

---

## 🚀 How to Run the Project  

⚠️ Run in **2 terminals**

---

## Terminal 1 - Backend  (FaceTrustAI)


```bash
# From FaceTrustAI_Nimo_ATMLProject/FaceTrustAI/
cd backend

# Create & activate virtual environment
python -m venv venv

# On Windows:
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create required data directories
mkdir -p data/users

# Run the backend
python main.py
```

## Terminal 2 - Frontend (Nimomart)
```bash
# From FaceTrustAI_Nimo_ATMLProject/FaceTrustAI/
cd frontend

# Install dependencies
npm install

# Create the .env file (important!)
echo "REACT_APP_API_URL=http://localhost:8000" > .env

# Start the React app
npm start
```

## Terminal3 - Frontend (FaceTrustAI)
```bash
cd frontend
npm install
echo REACT_APP_API_URL=http://localhost:8000 > .env
npm run dev
python main.py
```
