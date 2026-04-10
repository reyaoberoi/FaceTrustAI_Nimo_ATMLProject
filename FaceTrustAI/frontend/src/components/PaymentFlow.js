import React, { useState, useRef, useEffect } from "react";
import Webcam from "react-webcam";
import axios from "axios";

const API_URL = "http://localhost:8000";

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function RiskBadge({ score }) {
  const pct = Math.round(score * 100);
  const color = pct >= 80 ? "green" : pct >= 50 ? "yellow" : "red";
  const classes = {
    green: "bg-green-100 text-green-800",
    yellow: "bg-yellow-100 text-yellow-800",
    red: "bg-red-100 text-red-800",
  };
  return (
    <span className={`px-2 py-1 rounded text-sm font-medium ${classes[color]}`}>
      Risk Score: {pct}%
    </span>
  );
}

function DecisionBanner({ decision }) {
  const config = {
    APPROVED: { bg: "bg-green-50 border-green-400", text: "text-green-800", icon: "✅" },
    OTP_REQUIRED: { bg: "bg-yellow-50 border-yellow-400", text: "text-yellow-800", icon: "🔐" },
    BLOCKED: { bg: "bg-red-50 border-red-400", text: "text-red-800", icon: "🚫" },
  };
  const c = config[decision] ?? config.BLOCKED;
  return (
    <div className={`border-l-4 p-3 rounded ${c.bg} ${c.text} font-semibold text-lg`}>
      {c.icon} {decision}
    </div>
  );
}

function OtpPanel({ userId, onSuccess }) {
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [attempts, setAttempts] = useState(0);

  const MAX_ATTEMPTS = 3;

  const handleVerify = async () => {
    if (!otp.trim()) return;

    setLoading(true);
    setResult(null);

    try {
      const response = await axios.post(`${API_URL}/api/verify-otp`, {
        user_id: userId,
        otp: otp.trim(),
      });

      const data = response.data;
      setResult(data);

      if (data.decision === "APPROVED") {
        onSuccess(data);
      } else {
        setAttempts((prev) => prev + 1);
        setOtp("");
      }
    } catch {
      setResult({ decision: "BLOCKED", message: "OTP verification failed. Please try again." });
      setAttempts((prev) => prev + 1);
    }

    setLoading(false);
  };

  const blocked = attempts >= MAX_ATTEMPTS;

  return (
    <div className="space-y-3 mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
      <p className="text-yellow-800 font-medium text-sm">
        🔐 Face verified. Enter the OTP shown in backend logs to complete payment.
      </p>

      {blocked ? (
        <p className="text-red-700 font-semibold text-sm">
          Too many failed attempts. Please restart the verification.
        </p>
      ) : (
        <>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter 6-digit OTP"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && handleVerify()}
            className="w-full border border-yellow-300 px-3 py-2 rounded-lg text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-yellow-400"
          />

          <button
            onClick={handleVerify}
            disabled={loading || otp.length < 4}
            className="w-full bg-yellow-500 hover:bg-yellow-600 disabled:opacity-50 text-white font-semibold py-2 rounded-lg transition-colors"
          >
            {loading ? "Verifying OTP..." : "Verify OTP"}
          </button>

          {attempts > 0 && (
            <p className="text-xs text-red-600">
              {MAX_ATTEMPTS - attempts} attempt{MAX_ATTEMPTS - attempts !== 1 ? "s" : ""} remaining
            </p>
          )}
        </>
      )}

      {result && result.decision !== "APPROVED" && (
        <p className="text-red-700 text-sm">{result.message}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

function PaymentFlow() {
  const webcamRef = useRef(null);

  const [userId, setUserId] = useState("");
  const [amount, setAmount] = useState("100");
  const [verifyResult, setVerifyResult] = useState(null);
  const [finalResult, setFinalResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);

  // Parse query parameters for integration
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const amt = params.get("amount");
    const uid = params.get("user_id");
    if (amt) setAmount(amt);
    if (uid) setUserId(uid);
  }, []);

  const reset = () => {
    setVerifyResult(null);
    setFinalResult(null);
    setLoading(false);
    // Force webcam remount to fix "camera in use / blank" issues
    setCameraKey((prev) => prev + 1);
  };

  const captureAndVerify = async () => {
    if (!userId.trim()) {
      alert("Please enter a User ID");
      return;
    }

    setLoading(true);
    setVerifyResult(null);
    setFinalResult(null);

    try {
      const imageSrc = webcamRef.current.getScreenshot();
      if (!imageSrc) throw new Error("No image captured");
      
      const blob = await fetch(imageSrc).then((r) => r.blob());

      const formData = new FormData();
      formData.append("user_id", userId.trim());
      formData.append("amount", parseFloat(amount));
      formData.append("image", blob, "capture.jpg");

      const { data } = await axios.post(`${API_URL}/api/verify-payment`, formData);
      setVerifyResult(data);

      // If directly approved or blocked, that's the final result
      if (data.decision !== "OTP_REQUIRED") {
        setFinalResult(data);
      }
    } catch (err) {
      console.error("Verification error:", err);
      const errorData = { 
        decision: "BLOCKED", 
        message: "Verification failed. Ensure camera is working and try again.", 
        risk_score: 0 
      };
      setVerifyResult(errorData);
      setFinalResult(errorData);
    }

    setLoading(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

      {/* Left panel — camera */}
      <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
        <h2 className="text-2xl font-bold text-gray-800">Payment Verification</h2>

        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-600 ml-1">Account identifier</label>
          <input
            type="text"
            placeholder="User ID"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-600 ml-1">Payment Amount (INR)</label>
          <input
            type="number"
            placeholder="Amount"
            value={amount}
            min="1"
            onChange={(e) => setAmount(e.target.value)}
            className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-gray-50"
          />
        </div>

        <div className="relative aspect-video bg-gray-100 rounded-lg overflow-hidden border">
          <Webcam
            key={cameraKey}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            className="w-full h-full object-cover"
            mirrored={true}
            onUserMediaError={() => alert("Failed to access camera. Please check permissions.")}
          />
        </div>

        <button
          onClick={captureAndVerify}
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg transition-colors shadow-md"
        >
          {loading ? "Verifying face..." : "Verify & Pay Now"}
        </button>
      </div>

      {/* Right panel — results */}
      <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
        <h2 className="text-2xl font-bold text-gray-800">Verification Result</h2>

        {!verifyResult && !loading && (
          <div className="flex flex-col items-center justify-center h-48 border-2 border-dashed border-gray-200 rounded-lg text-gray-400 space-y-2">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <p className="text-sm">Capture your face to begin verification.</p>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center h-48 space-y-4 text-indigo-600">
            <svg className="animate-spin h-10 w-10" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <span className="font-medium">Analyzing facial patterns & liveness...</span>
          </div>
        )}

        {verifyResult && (
          <div className="space-y-4">
            <DecisionBanner decision={verifyResult.decision} />

            <div className="p-3 bg-gray-50 rounded-lg border border-gray-100 italic text-gray-600 text-sm">
              "{verifyResult.message}"
            </div>

            {verifyResult.risk_score !== undefined && (
              <div className="flex items-center justify-between p-3 bg-white border rounded-lg shadow-sm">
                <span className="text-sm text-gray-500">Security Confidence</span>
                <RiskBadge score={verifyResult.risk_score} />
              </div>
            )}

            {/* Score breakdown */}
            {verifyResult.details && (
              <div className="grid grid-cols-2 gap-3 text-[10px] uppercase tracking-wider text-gray-400 bg-gray-50 p-4 rounded-lg font-bold">
                <div className="flex flex-col">
                  <span>Face Match</span>
                  <span className="text-gray-700 text-sm">{(verifyResult.details.face_match * 100).toFixed(1)}%</span>
                </div>
                <div className="flex flex-col">
                  <span>Liveness</span>
                  <span className="text-gray-700 text-sm">{(verifyResult.details.liveness * 100).toFixed(1)}%</span>
                </div>
                <div className="flex flex-col">
                  <span>Deepfake Detection</span>
                  <span className="text-gray-700 text-sm">{(verifyResult.details.deepfake * 100).toFixed(1)}%</span>
                </div>
                <div className="flex flex-col">
                  <span>Emotion</span>
                  <span className="text-gray-700 text-sm capitalize">{verifyResult.details.emotion}</span>
                </div>
              </div>
            )}

            {/* OTP flow */}
            {verifyResult.decision === "OTP_REQUIRED" && !finalResult && (
              <OtpPanel userId={userId} onSuccess={(data) => setFinalResult(data)} />
            )}

            {/* Final approved result */}
            {finalResult && finalResult.decision === "APPROVED" && (
              <div className="p-6 bg-green-50 border-2 border-green-200 rounded-xl text-center space-y-3 shadow-sm animate-pulse">
                <p className="text-green-800 font-black text-xl">PAYMENT SUCCESSFUL</p>
                <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center mx-auto text-white text-2xl">✓</div>
                <p className="text-green-700 text-sm">Your secure transaction of ₹{amount} has been completed.</p>
                <button 
                  onClick={() => window.location.href = "http://localhost:5173"}
                  className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg font-bold transition-all"
                >
                  Return to Merchant
                </button>
              </div>
            )}

            {/* Final blocked result */}
            {finalResult && finalResult.decision === "BLOCKED" && (
              <div className="p-6 bg-red-50 border-2 border-red-200 rounded-xl text-center space-y-3">
                <p className="text-red-800 font-black text-xl">PAYMENT FAILED</p>
                <div className="w-12 h-12 bg-red-500 rounded-full flex items-center justify-center mx-auto text-white text-2xl">!</div>
                <p className="text-red-700 text-sm">Unauthorized access or high fraud risk detected.</p>
                {/* Show specific threshold gate failures */}
                {verifyResult?.gate_failures && verifyResult.gate_failures.length > 0 && (
                  <div className="mt-2 text-left bg-red-100 border border-red-300 rounded-lg p-3">
                    <p className="text-red-800 font-semibold text-xs mb-1">Threshold Failures:</p>
                    <ul className="list-disc list-inside text-red-700 text-xs space-y-1">
                      {verifyResult.gate_failures.map((reason, i) => (
                        <li key={i}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <button 
                  onClick={reset}
                  className="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-lg font-bold transition-all"
                >
                  Retry Verification
                </button>
              </div>
            )}

            {!finalResult && (
               <button
                 onClick={reset}
                 className="w-full mt-2 border border-gray-300 text-gray-500 py-2 rounded-lg hover:bg-gray-50 text-xs font-medium transition-colors"
               >
                 Reset & Start Over
               </button>
            )}
          </div>
        )}
      </div>

    </div>
  );
}

export default PaymentFlow;

