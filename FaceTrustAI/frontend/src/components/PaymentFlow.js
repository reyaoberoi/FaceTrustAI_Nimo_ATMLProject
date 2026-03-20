import React, { useState, useRef } from "react";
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

  const reset = () => {
    setVerifyResult(null);
    setFinalResult(null);
    setLoading(false);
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
    } catch {
      const err = { decision: "BLOCKED", message: "Verification failed. Please try again.", risk_score: 0 };
      setVerifyResult(err);
      setFinalResult(err);
    }

    setLoading(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

      {/* Left panel — camera */}
      <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
        <h2 className="text-2xl font-bold text-gray-800">Payment Verification</h2>

        <input
          type="text"
          placeholder="User ID"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />

        <input
          type="number"
          placeholder="Amount ($)"
          value={amount}
          min="1"
          onChange={(e) => setAmount(e.target.value)}
          className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />

        <Webcam
          ref={webcamRef}
          screenshotFormat="image/jpeg"
          className="w-full rounded-lg border"
          mirrored={true}
        />

        <button
          onClick={captureAndVerify}
          disabled={loading}
          className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3 rounded-lg transition-colors"
        >
          {loading ? "Verifying face..." : "Verify & Pay"}
        </button>
      </div>

      {/* Right panel — results */}
      <div className="bg-white rounded-lg shadow-lg p-6 space-y-4">
        <h2 className="text-2xl font-bold text-gray-800">Verification Result</h2>

        {!verifyResult && !loading && (
          <p className="text-gray-400 text-sm">Capture your face to begin verification.</p>
        )}

        {loading && (
          <div className="flex items-center space-x-2 text-indigo-600">
            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <span>Analyzing face...</span>
          </div>
        )}

        {verifyResult && (
          <div className="space-y-3">
            <DecisionBanner decision={verifyResult.decision} />

            <p className="text-gray-600 text-sm">{verifyResult.message}</p>

            {verifyResult.risk_score !== undefined && (
              <RiskBadge score={verifyResult.risk_score} />
            )}

            {/* Score breakdown */}
            {verifyResult.details && (
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-500 bg-gray-50 p-3 rounded">
                <span>Face Match: {(verifyResult.details.face_match * 100).toFixed(1)}%</span>
                <span>Liveness: {(verifyResult.details.liveness * 100).toFixed(1)}%</span>
                <span>Deepfake: {(verifyResult.details.deepfake * 100).toFixed(1)}%</span>
                <span>Emotion: {verifyResult.details.emotion}</span>
              </div>
            )}

            {/* OTP flow */}
            {verifyResult.decision === "OTP_REQUIRED" && !finalResult && (
              <OtpPanel userId={userId} onSuccess={(data) => setFinalResult(data)} />
            )}

            {/* Final approved result */}
            {finalResult && finalResult.decision === "APPROVED" && (
              <div className="p-4 bg-green-50 border border-green-300 rounded-lg text-center">
                <p className="text-green-800 font-bold text-lg">✅ Payment Approved</p>
                <p className="text-green-700 text-sm mt-1">{finalResult.message}</p>
              </div>
            )}

            {/* Final blocked result */}
            {finalResult && finalResult.decision === "BLOCKED" && (
              <div className="p-4 bg-red-50 border border-red-300 rounded-lg text-center">
                <p className="text-red-800 font-bold text-lg">🚫 Payment Blocked</p>
                <p className="text-red-700 text-sm mt-1">{finalResult.message}</p>
              </div>
            )}

            <button
              onClick={reset}
              className="w-full mt-2 border border-gray-300 text-gray-600 py-2 rounded-lg hover:bg-gray-50 text-sm transition-colors"
            >
              Try Again
            </button>
          </div>
        )}
      </div>

    </div>
  );
}

export default PaymentFlow;
