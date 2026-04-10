class RiskScoringEngine:
    def __init__(self):
        # Weights for risk calculation
        self.weights = {
            'face_match': 0.4,
            'liveness': 0.2,
            'deepfake': 0.2,
            'emotion': 0.2
        }
        
        # Overall risk-score thresholds (weighted composite)
        self.approve_threshold = 0.8
        self.otp_threshold = 0.5

        # ── Individual model gate thresholds ──
        # These are hard gates: if ANY gate fails the transaction is BLOCKED
        # regardless of the overall composite score.
        self.face_match_min = 0.82     # ≥ 82% similarity required
        self.liveness_min = 0.70       # ≥ 70% liveness required
        self.deepfake_max = 0.40       # ≤ 40% deepfake probability allowed
        #   NOTE: deepfake_confidence from the detector means
        #   "confidence that the image is REAL" (higher = more likely real).
        #   So we invert: deepfake_probability = 1 − deepfake_confidence.

    # ------------------------------------------------------------------
    # Gate check – returns (passed: bool, reasons: list[str])
    # ------------------------------------------------------------------
    def check_gates(
        self,
        face_match_score: float,
        liveness_score: float,
        deepfake_confidence: float,
    ) -> tuple[bool, list[str]]:
        """
        Hard-gate verification for individual model scores.

        Returns
        -------
        passed : bool
            True if ALL gates pass.
        reasons : list[str]
            Human-readable list of which gates failed (empty when passed=True).
        """
        reasons: list[str] = []

        if face_match_score < self.face_match_min:
            reasons.append(
                f"Face match too low: {face_match_score*100:.1f}% "
                f"(minimum {self.face_match_min*100:.0f}%)"
            )

        if liveness_score < self.liveness_min:
            reasons.append(
                f"Liveness too low: {liveness_score*100:.1f}% "
                f"(minimum {self.liveness_min*100:.0f}%)"
            )

        # deepfake_confidence = probability image is REAL
        # deepfake_probability = 1 − deepfake_confidence
        deepfake_probability = 1.0 - deepfake_confidence
        if deepfake_probability > self.deepfake_max:
            reasons.append(
                f"Deepfake risk too high: {deepfake_probability*100:.1f}% "
                f"(maximum {self.deepfake_max*100:.0f}%)"
            )

        return (len(reasons) == 0, reasons)

    # ------------------------------------------------------------------
    def calculate_risk_score(
        self,
        face_match_score: float,
        liveness_score: float,
        deepfake_confidence: float,
        emotion_stability_score: float
    ) -> float:
        """
        Calculate overall risk score using weighted average.

        Formula:
        risk_score = (face_match × 0.4) + (liveness × 0.2) +
                     (deepfake × 0.2) + (emotion × 0.2)
        """
        risk_score = (
            face_match_score * self.weights['face_match'] +
            liveness_score * self.weights['liveness'] +
            deepfake_confidence * self.weights['deepfake'] +
            emotion_stability_score * self.weights['emotion']
        )
        
        return round(risk_score, 3)
    
    def make_decision(self, risk_score: float, amount: float) -> tuple:
        """
        Make payment decision based on risk score and amount.

        Returns: (decision, message)
        - APPROVED     : High confidence, proceed with payment
        - OTP_REQUIRED : Medium confidence, require additional verification
        - BLOCKED      : Low confidence, block transaction
        """
        # Adjust thresholds based on amount
        approve_threshold = self.approve_threshold
        otp_threshold = self.otp_threshold
        
        if amount > 5000:
            approve_threshold += 0.1
            otp_threshold += 0.1
        elif amount > 1000:
            approve_threshold += 0.05
            otp_threshold += 0.05
        
        if risk_score >= approve_threshold:
            return (
                "APPROVED",
                f"Payment of ₹{amount:.2f} approved successfully!"
            )
        elif risk_score >= otp_threshold:
            return (
                "OTP_REQUIRED",
                f"Additional verification required for ₹{amount:.2f}. Please enter OTP."
            )
        else:
            return (
                "BLOCKED",
                f"Payment of ₹{amount:.2f} blocked due to security concerns."
            )
