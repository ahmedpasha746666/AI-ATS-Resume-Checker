"""LEGACY Streamlit UI. The main app is now the React dashboard (frontend/) + FastAPI (server.py).
Still works: streamlit run app.py
"""
import streamlit as st  # Streamlit: builds the web UI
from src.data_loader import extract_text  # Reads text from PDF/DOCX/TXT files
from src.ats_checker import check_resume  # Runs the full ATS resume check

# ---- Page setup ----
st.set_page_config(page_title="AI ATS Resume Checker")  # Browser tab title
st.title("AI ATS Resume Checker")  # Big heading at the top of the page

# ---- Input section ----
resume_file = st.file_uploader("Resume (PDF/DOCX)", type=["pdf", "docx", "txt"])  # Upload box for the resume
jd_text = st.text_area("Job Description (paste text)")  # Text box to paste the job description
jd_file = st.file_uploader("Or upload Job Description (PDF/DOCX)", type=["pdf", "docx", "txt"])  # Or upload the JD as a file

# ---- Run the check when the button is clicked ----
if st.button("Check Match"):
    # Stop if no resume was uploaded
    if not resume_file:
        st.error("Please upload a resume.")
    # Stop if no job description was given (neither pasted nor uploaded)
    elif not jd_text.strip() and not jd_file:
        st.error("Please paste or upload a job description.")
    # Both inputs are ready, so run the analysis
    else:
        resume_text = extract_text(resume_file)  # Get plain text from the resume file
        final_jd_text = jd_text.strip() or extract_text(jd_file)  # Use pasted JD text first, otherwise read the JD file

        # Show a loading spinner while the check runs
        with st.spinner("Analyzing..."):
            result = check_resume(resume_text, final_jd_text)  # Get the match score + LLM analysis

        # ---- Show the results ----
        st.metric("Overall ATS Score", f"{result['overall_score']}/100")  # Weighted overall score
        st.caption(f"Semantic match: {result['match_score']}%")

        # Keywords from the JD that are in the resume
        st.subheader("✅ Matched Keywords")
        st.write(", ".join(result["matched_keywords"]) or "None")  # Comma-separated list, or "None" if empty

        # Keywords from the JD that are missing from the resume
        st.subheader("❌ Missing Keywords")
        st.write(", ".join(result["missing_keywords"]) or "None")  # Comma-separated list, or "None" if empty

        # What makes the resume a good fit
        st.subheader("💪 Strengths")
        for s in result["strengths"]:
            st.markdown(f"- {s}")  # Show each strength as a bullet point

        # Weak points or missing qualifications
        st.subheader("⚠️ Gaps")
        for g in result["gaps"]:
            st.markdown(f"- {g}")  # Show each gap as a bullet point

        # Ideas to improve the resume for this job
        st.subheader("💡 Suggestions")
        for s in result["suggestions"]:
            st.markdown(f"- **{s['priority'].upper()}**: {s['text']}")  # Show each suggestion as a bullet point