import React, { useState, useEffect, useRef, useContext } from 'react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import { FiArrowLeft, FiFolder, FiMic, FiVolume2, FiRefreshCw } from 'react-icons/fi';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Add } from '../store/redux/cart/CartAction';
import Swal from 'sweetalert2';
import StickmanCompanion from '../components/StickmanCompanion';
import EditableText from '../components/EditableText/EditableText';
import authContext from '../store/store';
import { jwtDecode } from 'jwt-decode';

const StickmanWithBubble = ({ mood, context, layoutId, className, bubblePosition = 'left', customTransition }) => {
    const getBubbleStyles = () => {
        if (bubblePosition === 'right') return {
            bubble: "absolute -top-24 left-16 w-56",
        };
        if (bubblePosition === 'none') return {
            bubble: "relative w-56",
        };
        // default left
        return {
            bubble: "absolute -top-24 -left-32 w-56",
        };
    };

    const styles = getBubbleStyles();

    return (
        <motion.div 
            layoutId={layoutId}
            className={`absolute z-20 pointer-events-none hidden lg:block ${className}`}
            transition={customTransition || { type: "spring", stiffness: 50, damping: 15 }}
        >
            <AnimatePresence>
                {context && context.message && (
                    <motion.div 
                        className={`${styles.bubble} bg-white/80 backdrop-blur-2xl border border-white/50 shadow-[inset_0_1px_2px_rgba(255,255,255,0.8),_0_8px_20px_rgba(0,0,0,0.15)] rounded-2xl p-4 text-sm font-bold text-center text-gray-800`}
                        initial={{ opacity: 0, y: 10, scale: 0.8 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                    >
                        {context.message}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001";

const StudentPronunciation = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const { token } = useContext(authContext);
    const courseActivities = location.state?.speakingActivities || null;
    const courseName = location.state?.courseName || null;

    // Derive userEmail from JWT token
    let userEmail = null;
    try {
        if (token) userEmail = jwtDecode(token).email;
    } catch (_) {}

    const [activities, setActivities] = useState([]);
    const [latestActivity, setLatestActivity] = useState(null);
    const [selectedActivity, setSelectedActivity] = useState(null);
    const [selectedPackPreview, setSelectedPackPreview] = useState(null);
    const [accessMap, setAccessMap] = useState({}); // { [activityId]: { hasAccess, accessType, attemptsLeft } }
    
    const [selectedTask, setSelectedTask] = useState(null);
    const [recordingSentenceIndex, setRecordingSentenceIndex] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [loadingResult, setLoadingResult] = useState(false);
    const [listenedSentences, setListenedSentences] = useState({});
    
    // Mascot state
    const [mascotMood, setMascotMood] = useState('waving'); // 'idle', 'happy', 'sad'
    const [activeStickmanLocation, setActiveStickmanLocation] = useState('header');
    const [companionContext, setCompanionContext] = useState({ message: "¡Hola! Selecciona un pack de práctica para comenzar.", animation: "waving" });
    
    const [results, setResults] = useState({});
    const [errorMsg, setErrorMsg] = useState('');
    const [liveTranscript, setLiveTranscript] = useState('');
    
    const recognitionRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const audioChunksRef = useRef([]);
    const selectedTaskRef = useRef(null);
    const sentenceIndexRef = useRef(null);
    const transcriptRef = useRef('');
    const hasSpeechErrorRef = useRef(false);
    const [voices, setVoices] = useState([]);

    const [scrollPosition, setScrollPosition] = useState(0);
    const [taskScrollY, setTaskScrollY] = useState(0);

    const [selectedCategory, setSelectedCategory] = useState(null);

    // Pagination & Stats State
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [activitySteps, setActivitySteps] = useState([]);
    const [activityStartTime, setActivityStartTime] = useState(null);
    const [isActivityFinished, setIsActivityFinished] = useState(false);
    const [activityStats, setActivityStats] = useState(null);
    const [activityAiSummary, setActivityAiSummary] = useState({ loading: false, data: null, error: null });

    const handleSelectActivity = (activity) => {
        setSelectedActivity(activity);
        if (activity) {
            const steps = [];
            activity.PronunciationTasks?.forEach((task, tIndex) => {
                const sentences = Array.isArray(task.expected_text) ? task.expected_text : [task.expected_text];
                sentences.forEach((sentence, sIndex) => {
                    steps.push({ task, taskIndex: tIndex, sentence, sentenceIndex: sIndex });
                });
            });
            setActivitySteps(steps);
            setCurrentStepIndex(0);
            setActivityStartTime(Date.now());
            setIsActivityFinished(false);
            setActivityStats(null);
            setActivityAiSummary({ loading: false, data: null, error: null });
            setResults({});
            setListenedSentences({});

            setTaskScrollY(window.scrollY);
            setActiveStickmanLocation('tutorial-start');
            setMascotMood('waving');
            setCompanionContext(null); // No bubble while dropping
            
            setTimeout(() => {
                setActiveStickmanLocation('tutorial-end');
                setMascotMood('moonwalking_in_place');
                
                setTimeout(() => {
                    setMascotMood('pointing');
                    setCompanionContext({ message: "¡Toca aquí para empezar!", animation: "pointing" });
                }, 2500);
            }, 500);
        } else {
            setMascotMood('waving');
            setActiveStickmanLocation('header');
            setCompanionContext({ message: "¡Hola! Selecciona un pack de práctica para comenzar.", animation: "waving" });
        }
    };

    const fetchActivities = async () => {
        try {
            let fetchedData = [];
            const res = await axios.get(`${API_URL}/api/pronunciation/activities`);
            fetchedData = res.data;
            
            if (courseActivities && Array.isArray(courseActivities)) {
                fetchedData = fetchedData.filter(a => courseActivities.includes(a.id));
            }
            
            setActivities(fetchedData);
            
            if (selectedActivity) {
                const updatedActivity = fetchedData.find(a => a.id === selectedActivity.id);
                setSelectedActivity(updatedActivity || null);
            }

            // Fetch access status for all paid packs
            const paidPacks = fetchedData.filter(a => a.price > 0);
            if (paidPacks.length > 0) {
                const accessResults = await Promise.all(
                    paidPacks.map(a =>
                        axios.get(`${API_URL}/api/pronunciation/activities/${a.id}/access`, {
                            params: { user_email: userEmail }
                        }).then(r => ({ id: a.id, ...r.data })).catch(() => ({ id: a.id, hasAccess: true, accessType: 'trial', attemptsLeft: 2 }))
                    )
                );
                const map = {};
                accessResults.forEach(r => { map[r.id] = r; });
                setAccessMap(map);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const fetchLatestActivity = async () => {
        try {
            const res = await axios.get(`${API_URL}/api/pronunciation/activities`);
            let data = res.data;
            if (courseActivities && Array.isArray(courseActivities)) {
                data = data.filter(a => courseActivities.includes(a.id));
            }
            if (data && data.length > 0) {
                const sorted = data.sort((a, b) => new Date(b.createdAt || b.assigned_date) - new Date(a.createdAt || a.assigned_date));
                setLatestActivity(sorted[0]);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const fetchActivitySummary = async (stepsList, resMap, activityObj) => {
        const attempts = (stepsList || [])
            .map((st, idx) => {
                const senRes = resMap?.[st.task.id]?.[st.sentenceIndex];
                if (!senRes?.evaluation) return null;
                const evalObj = senRes.evaluation;
                const score = Number(evalObj.score || 0);
                const subScore = Math.min(25, Math.max(0, Math.round(score / 4)));
                const isOpen = st.task.task_type === 'open_question';
                const pronWords = Array.isArray(evalObj.errors)
                    ? evalObj.errors
                        .map((e) => (typeof e === 'string' ? e : e?.word))
                        .filter(Boolean)
                        .join(', ')
                    : '';
                const grammarErrors = Array.isArray(evalObj.mistakes)
                    ? evalObj.mistakes.map((m) =>
                        typeof m === 'string'
                            ? { incorrect: '', correct: '', rule_es: m }
                            : { incorrect: m?.incorrect || '', correct: m?.correct || '', rule_es: m?.reason || m?.rule_es || '' }
                    )
                    : [];

                return {
                    questionIndex: idx + 1,
                    question: isOpen ? st.task.instruction : st.sentence,
                    vocab: Array.isArray(st.task.useful_words) ? st.task.useful_words : [],
                    total: score,
                    transcribed_text: senRes.attempt?.transcribed_text || '',
                    relevance: { score: subScore, comment_es: evalObj.feedback_text || '' },
                    grammar: { score: subScore, comment_es: isOpen ? (evalObj.feedback_text || '') : '' },
                    vocabulary: { score: subScore, comment_es: '' },
                    pronunciation: {
                        score: subScore,
                        comment_es: !isOpen ? (evalObj.feedback_text || '') : '',
                        specific_words: pronWords
                    },
                    grammar_errors: grammarErrors,
                    correction_en: !isOpen ? st.sentence : '',
                    pron_tip_es: evalObj.feedback_text || ''
                };
            })
            .filter(Boolean);

        if (attempts.length === 0) return;

        setActivityAiSummary({ loading: true, data: null, error: null });
        try {
            const res = await axios.post(`${API_URL}/api/pronunciation/summarize-scenario`, {
                courseName: courseName || activityObj?.title || 'Pronunciation Practice',
                scenarioTitle: activityObj?.title || 'Speaking Activity',
                attempts
            });
            setActivityAiSummary({ loading: false, data: res.data, error: null });
        } catch (err) {
            console.error('Activity summary error:', err?.response?.data || err);
            setActivityAiSummary({
                loading: false,
                data: null,
                error: 'No se pudo generar la síntesis adicional con IA, pero aquí tienes el detalle completo por paso.'
            });
        }
    };

    const handleNextStep = async () => {
        if (currentStepIndex < activitySteps.length - 1) {
            setCurrentStepIndex(prev => prev + 1);
            setMascotMood('idle');
            setCompanionContext(null);
        } else {
            const totalTime = Date.now() - activityStartTime;
            let totalScore = 0;
            let count = 0;
            Object.values(results).forEach(taskRes => {
                Object.values(taskRes).forEach(senRes => {
                    totalScore += senRes.evaluation.score;
                    count++;
                });
            });
            const avgScore = count > 0 ? Math.round(totalScore / count) : 0;
            
            setActivityStats({ time: totalTime, average: avgScore });
            setIsActivityFinished(true);
            setActiveStickmanLocation('floating');
            setMascotMood('dancing');
            setCompanionContext({ message: "¡Excelente! Has terminado la actividad.", animation: "dancing" });

            fetchActivitySummary(activitySteps, results, selectedActivity);

            try {
                await axios.post(`${API_URL}/api/pronunciation/activity-complete`, {
                    activity_id: selectedActivity.id,
                    average_score: avgScore,
                    time_spent: Math.round(totalTime / 1000)
                });
            } catch(e) {
                console.error("Failed to save activity score", e);
            }
        }
    };

    useEffect(() => {
        fetchActivities();
        fetchLatestActivity();
        
        const loadVoices = () => {
            const availableVoices = window.speechSynthesis.getVoices();
            setVoices(availableVoices);
        };
        if ('speechSynthesis' in window) {
            loadVoices();
            window.speechSynthesis.onvoiceschanged = loadVoices;
        }

        const handleScroll = () => setScrollPosition(window.scrollY);
        window.addEventListener('scroll', handleScroll, { passive: true });

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = true;
            recognitionRef.current.interimResults = true;
            recognitionRef.current.lang = 'en-US';
            
            recognitionRef.current.onresult = (event) => {
                let currentTranscript = '';
                for (let i = 0; i < event.results.length; i++) {
                    currentTranscript += event.results[i][0].transcript + ' ';
                }
                const cleanedTranscript = currentTranscript.trim();
                transcriptRef.current = cleanedTranscript;
                setLiveTranscript(cleanedTranscript);
            };
            
            recognitionRef.current.onerror = (event) => {
                hasSpeechErrorRef.current = true;
                // Silently ignore web speech errors since we rely on MediaRecorder now
            };

            recognitionRef.current.onend = () => {
                // Do not evaluate here anymore, MediaRecorder will handle it
                setLiveTranscript('');
            };
        } else {
            setErrorMsg("Tu navegador no soporta la Web Speech API. Por favor, usa Google Chrome o Edge actualizado.");
        }

        return () => window.removeEventListener('scroll', handleScroll);
    }, []); // Run once on mount

    useEffect(() => {
        if (isRecording || loadingResult || ['happy', 'sad', 'dancing', 'moonwalking'].includes(mascotMood)) return;

        const isScrolledDown = scrollPosition > 350;

        if (activeStickmanLocation && (activeStickmanLocation.includes('-') || activeStickmanLocation.startsWith('tutorial'))) {
            // Stay attached to the task! Do not float.
        } else {
            // Not attached to task
            if (isScrolledDown && activeStickmanLocation !== 'floating') {
                setActiveStickmanLocation('floating');
                setMascotMood('slide_in_right');
                setCompanionContext({ message: "¡Aquí estoy! Busca los micrófonos para practicar.", animation: "waving" });
                setTimeout(() => {
                    setMascotMood(prev => prev === 'slide_in_right' ? 'waving' : prev);
                }, 1200);
            } else if (!isScrolledDown && !activeStickmanLocation?.startsWith(selectedActivity ? 'tutorial' : 'header')) {
                const target = selectedActivity ? 'tutorial-end' : 'header';
                setActiveStickmanLocation(target);
                if (target === 'header') {
                    setMascotMood('waving');
                    setCompanionContext({ 
                        message: "¡Hola! Selecciona un día en el calendario para ver tus ejercicios.", 
                        animation: "waving" 
                    });
                }
            }
        }
    }, [scrollPosition, isRecording, loadingResult, mascotMood, selectedActivity, activeStickmanLocation, taskScrollY]);

    const startRecording = async (task, sentenceIndex) => {
        setTaskScrollY(window.scrollY);
        setSelectedTask(task);
        selectedTaskRef.current = task;
        setRecordingSentenceIndex(sentenceIndex);
        sentenceIndexRef.current = sentenceIndex;
        transcriptRef.current = '';
        hasSpeechErrorRef.current = false;
        setLiveTranscript('');
        setErrorMsg('');
        setIsRecording(true);
        setCompanionContext(null); // Reset context
        
        // Fetch contextual message
        const sentencesArray = Array.isArray(task.expected_text) ? task.expected_text : [task.expected_text];
        const sentence = (task.task_type === 'open_question' ? task.instruction : sentencesArray[sentenceIndex]) || task.instruction || task.title || "";
        if (sentence) {
            axios.post(`${API_URL}/api/pronunciation/companion-context`, {
                text: sentence,
                activityTitle: selectedActivity?.title || "",
                taskTitle: task.title || "",
                taskType: task.task_type || "pronunciation"
            })
                .then(res => {
                    setCompanionContext(res.data);
                    if (res.data.animation) {
                        setMascotMood(res.data.animation);
                    }
                })
                .catch(err => console.error("Failed to fetch companion context", err));
        }
        
        if (activeStickmanLocation !== `${task.id}-${sentenceIndex}`) {
            setMascotMood('walking');
            setActiveStickmanLocation(`${task.id}-${sentenceIndex}`);
            // Wait for walk to finish, but don't reset to idle if AI already set a mood
            setTimeout(() => {
                setMascotMood(prev => prev === 'walking' ? 'idle' : prev);
            }, 800); 
        }
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;
            audioChunksRef.current = [];
            
            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) audioChunksRef.current.push(event.data);
            };
            
            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = () => {
                    const base64Audio = reader.result.split(',')[1];
                    evaluateSpeech(transcriptRef.current, base64Audio, mediaRecorder.mimeType || 'audio/webm', selectedTaskRef.current, sentenceIndexRef.current);
                    transcriptRef.current = ''; 
                };
                stream.getTracks().forEach(track => track.stop());
            };
            
            mediaRecorder.start();
        } catch (err) {
            console.error('MediaRecorder error:', err);
            hasSpeechErrorRef.current = true;
            if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                setErrorMsg('❌ Permiso denegado: Por favor permite el acceso al micrófono.');
            } else {
                setErrorMsg('❌ Error al acceder al micrófono: ' + err.message);
            }
            setIsRecording(false);
            setRecordingSentenceIndex(null);
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.start(); } catch(e){}
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        if (recognitionRef.current && isRecording) {
            try { recognitionRef.current.stop(); } catch(e){}
        }
        setIsRecording(false);
        setRecordingSentenceIndex(null);
    };

    const evaluateSpeech = async (transcript, audioBase64, mimeType, currentTask, sentenceIndex) => {
        setLoadingResult(true);
        try {
            const taskToEvaluate = currentTask || selectedTaskRef.current;
            if (!taskToEvaluate) throw new Error("No task selected");
            
            const hasListened = !!listenedSentences[`${taskToEvaluate.id}-${sentenceIndex}`];
            const endpoint = taskToEvaluate.task_type === 'open_question' ? '/evaluate-open' : '/evaluate';

            const res = await axios.post(`${API_URL}/api/pronunciation${endpoint}`, {
                task_id: taskToEvaluate.id,
                transcribed_text: transcript || "",
                audio_base64: audioBase64,
                mime_type: mimeType,
                sentence_index: sentenceIndex,
                student_id: null,
                user_email: userEmail,
                has_listened: hasListened,
                courseName: selectedActivity?.title || ""
            });
            
            setResults(prev => ({
                ...prev,
                [taskToEvaluate.id]: {
                    ...(prev[taskToEvaluate.id] || {}),
                    [sentenceIndex]: res.data
                }
            }));

            const { score, companionMessage, companionAnimation } = res.data.evaluation || {};

            if (companionMessage && companionAnimation) {
                setMascotMood(companionAnimation);
                setCompanionContext({ message: companionMessage, animation: companionAnimation });
            } else {
                if (score >= 80) setMascotMood('dancing');
                else if (score < 50) setMascotMood('sad');
                else setMascotMood('idle');
            }

            // Revert mood after 5 seconds if not interacting
            setTimeout(() => {
                setMascotMood('idle');
                setCompanionContext(null);
            }, 6000);

        } catch (error) {
            console.error("Evaluation error:", error);
            if (error.response && error.response.status === 402) {
                setErrorMsg(`🔒 ${error.response.data.message || "Debes desbloquear este Pack para continuar."}`);
                setMascotMood('sad');
                setCompanionContext({ message: "¡Oh no! Has alcanzado el límite de prueba gratuita.", animation: "sad" });
            } else {
                setErrorMsg("Ocurrió un error al evaluar tu pronunciación.");
            }
        } finally {
            setLoadingResult(false);
        }
    };

    const playWord = (word) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel(); 
            const utterance = new SpeechSynthesisUtterance(word);
            utterance.lang = 'en-US';
            utterance.rate = 0.9; 
            
            const femaleVoice = voices.find(voice => 
                voice.lang.includes('en') && 
                (voice.name.includes('Female') || voice.name.includes('Zira') || voice.name.includes('Samantha') || voice.name.includes('Victoria') || voice.name.includes('Google US English'))
            );
            if (femaleVoice) {
                utterance.voice = femaleVoice;
            }

            window.speechSynthesis.speak(utterance);
        } else {
            setErrorMsg("Tu navegador no soporta la lectura en voz alta.");
        }
    };

    const handlePlaySentence = (task, index, sentence) => {
        setListenedSentences(prev => ({ ...prev, [`${task.id}-${index}`]: true }));
        playWord(sentence);
    };

    const handleBuyPack = () => {
        if (!selectedActivity || selectedActivity.price <= 0) return;
        dispatch(Add({
            ProductId: `ai-${selectedActivity.id}`,
            id: `ai-pack-${selectedActivity.id}`,
            title: selectedActivity.title,
            price: Number(selectedActivity.price),
            precioAlPublico: Number(selectedActivity.price),
            precioMayorista: Number(selectedActivity.price),
            image: "https://ik.imagekit.io/yryz026j5/pngtree-ai-artificial-intelligence-icon-png-image_6565152-removebg-preview_H_w4E1c_X.png",
            quantity: 1,
            color: "unico",
            storage: "unico",
            esInfoproducto: true
        }));
        
        Swal.fire({
            title: "¡Pack Agregado!",
            text: "El Pack de IA se ha añadido a tu carrito.",
            icon: "success",
            confirmButtonColor: "#9b59b6"
        }).then(() => {
            navigate('/cart');
        });
    };


    const renderActiveStep = () => {
        if (isActivityFinished) {
            const stepSummaries = activitySteps.map((st, idx) => {
                const senRes = results[st.task.id]?.[st.sentenceIndex];
                const evalObj = senRes?.evaluation || null;
                const isOpen = st.task.task_type === 'open_question';
                const prompt = isOpen ? st.task.instruction : st.sentence;
                const useful = Array.isArray(st.task.useful_words) ? st.task.useful_words : [];
                const used = Array.isArray(evalObj?.used_words) ? evalObj.used_words : [];
                const missed = useful.filter((w) => !used.some((u) => String(u).toLowerCase() === String(w).toLowerCase()));
                return {
                    idx,
                    stepNum: idx + 1,
                    isOpen,
                    prompt,
                    sentence: st.sentence,
                    score: evalObj?.score ?? null,
                    transcribed: senRes?.attempt?.transcribed_text || '',
                    feedback: evalObj?.feedback_text || evalObj?.companionMessage || '',
                    errors: Array.isArray(evalObj?.errors) ? evalObj.errors : [],
                    mistakes: Array.isArray(evalObj?.mistakes) ? evalObj.mistakes : [],
                    used,
                    missed
                };
            });

            const pronErrorMap = new Map();
            stepSummaries.forEach((st) => {
                st.errors.forEach((err) => {
                    const word = typeof err === 'string' ? err : err?.word;
                    const reason = typeof err === 'string' ? 'Escucha la pronunciación modelo y repítela en voz alta.' : err?.reason || '';
                    const cleanWord = String(word || '').trim();
                    if (cleanWord && !pronErrorMap.has(cleanWord.toLowerCase())) {
                        pronErrorMap.set(cleanWord.toLowerCase(), { word: cleanWord, phonetic_tip_es: reason });
                    }
                });
            });

            const localGrammarMistakes = [];
            stepSummaries.forEach((st) => {
                st.mistakes.forEach((m) => {
                    const text = typeof m === 'string' ? m : `${m?.incorrect || ''} ${m?.correct ? `→ ${m.correct}` : ''} ${m?.reason || ''}`.trim();
                    if (text) {
                        localGrammarMistakes.push({
                            question_ref: `Paso ${st.stepNum}`,
                            incorrect: typeof m === 'object' ? m?.incorrect || '' : '',
                            correct: typeof m === 'object' ? m?.correct || '' : '',
                            rule_es: typeof m === 'string' ? m : m?.reason || m?.rule_es || text
                        });
                    }
                });
            });

            const usedVocabSet = new Set();
            const missedVocabSet = new Set();
            stepSummaries.forEach((st) => {
                st.used.forEach((w) => usedVocabSet.add(w));
                st.missed.forEach((w) => missedVocabSet.add(w));
            });
            const usedVocabList = Array.from(usedVocabSet);
            const missedVocabList = Array.from(missedVocabSet).filter(
                (w) => !usedVocabList.some((u) => String(u).toLowerCase() === String(w).toLowerCase())
            );

            const aiData = activityAiSummary.data;
            const mergedPronList = [];
            const seenPron = new Set();
            (aiData?.pronunciation_focus || []).forEach((p) => {
                const w = String(p?.word || '').trim();
                if (w && !seenPron.has(w.toLowerCase())) {
                    seenPron.add(w.toLowerCase());
                    mergedPronList.push({ word: w, phonetic_tip_es: p.phonetic_tip_es || '' });
                }
            });
            Array.from(pronErrorMap.values()).forEach((p) => {
                if (!seenPron.has(p.word.toLowerCase())) {
                    seenPron.add(p.word.toLowerCase());
                    mergedPronList.push(p);
                }
            });

            const finalGrammarList = aiData?.grammar_issues?.length ? aiData.grammar_issues : localGrammarMistakes;
            const finalVocabUpgrades = aiData?.vocabulary_upgrades || [];
            const finalActionPlan = aiData?.action_plan_es?.length
                ? aiData.action_plan_es
                : [
                    mergedPronList.length > 0
                        ? `Practica escuchando y repitiendo las palabras con error de pronunciación: ${mergedPronList.slice(0, 3).map((p) => `"${p.word}"`).join(', ')}.`
                        : 'Escucha nuevamente las oraciones modelo y enfócate en el ritmo y la entonación.',
                    finalGrammarList.length > 0
                        ? `Corrige las estructuras señaladas antes de volver a grabar (${finalGrammarList[0].correct || finalGrammarList[0].rule_es}).`
                        : 'Mantén frases completas y claras conectando tus ideas con naturalidad.',
                    missedVocabList.length > 0
                        ? `Incorpora las palabras clave pendientes en tu próximo intento: ${missedVocabList.slice(0, 3).join(', ')}.`
                        : 'Repite los pasos con menor puntaje hasta superar el 85% en cada uno.'
                ];

            const avgVal = activityStats?.average ?? 0;
            const badgeText = avgVal >= 85 ? '🏆 ¡Excelente desempeño!' : avgVal >= 70 ? '🌟 ¡Muy buen trabajo!' : avgVal >= 55 ? '👏 Buen avance, sigue puliendo' : '💪 Sigue practicando paso a paso';

            return (
                <div className="fixed inset-0 z-50 bg-[#0c0d12] overflow-y-auto px-4 sm:px-6 py-10 font-sans">
                    <div className="fixed inset-0 pointer-events-none overflow-hidden">
                        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[300px] bg-purple-500/10 blur-[120px] rounded-full transform -rotate-12"></div>
                    </div>

                    <div className="relative z-10 max-w-3xl mx-auto flex flex-col gap-6 pb-12">
                        {/* Header & Main Score */}
                        <div className="rounded-3xl bg-[#141622]/90 border border-white/10 p-6 sm:p-8 text-center backdrop-blur-md">
                            <p className="text-[11px] uppercase tracking-[0.25em] text-purple-300 font-bold mb-2">
                                {selectedActivity?.title || 'REPORTE FINAL'}
                            </p>
                            <h2 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight mb-2">
                                REPORTE DE RESULTADOS
                            </h2>
                            <p className="text-xs text-white/60 mb-6">{badgeText}</p>

                            <div className="grid grid-cols-3 gap-4 max-w-md mx-auto pt-4 border-t border-white/10">
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest mb-1 text-white/40">PUNTAJE</p>
                                    <p className="text-3xl font-black text-purple-300">{avgVal}%</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest mb-1 text-white/40">TIEMPO</p>
                                    <p className="text-3xl font-light text-white">
                                        {Math.floor((activityStats?.time || 0) / 60000)}:
                                        {String(Math.floor(((activityStats?.time || 0) % 60000) / 1000)).padStart(2, '0')}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase tracking-widest mb-1 text-white/40">PASOS</p>
                                    <p className="text-3xl font-light text-white">
                                        {stepSummaries.filter((s) => s.score !== null).length}/{stepSummaries.length}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* AI Coaching Summary */}
                        {activityAiSummary.loading && (
                            <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 p-4 flex items-center gap-3">
                                <div className="w-5 h-5 border-2 border-purple-300/30 border-t-purple-300 rounded-full animate-spin shrink-0"></div>
                                <p className="text-xs text-white/80">
                                    Generando diagnóstico completo de pronunciación, gramática y plan de mejora con IA…
                                </p>
                            </div>
                        )}

                        {activityAiSummary.error && !activityAiSummary.loading && (
                            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between gap-3 flex-wrap">
                                <span className="text-xs text-white/70">{activityAiSummary.error}</span>
                                <button
                                    type="button"
                                    onClick={() => fetchActivitySummary(activitySteps, results, selectedActivity)}
                                    className="px-3.5 py-1.5 rounded-full bg-purple-500/25 hover:bg-purple-500/40 text-purple-200 border border-purple-400/30 text-xs font-bold transition-colors"
                                >
                                    Reintentar síntesis IA
                                </button>
                            </div>
                        )}

                        {aiData?.executive_summary_es && (
                            <div className="rounded-2xl bg-[#141622]/90 border border-purple-400/30 p-5 space-y-3">
                                <p className="text-[10px] uppercase tracking-[0.2em] text-purple-300 font-bold">
                                    DIAGNÓSTICO PERSONALIZADO
                                </p>
                                <p className="text-sm text-white/90 leading-relaxed">{aiData.executive_summary_es}</p>
                                {aiData.strengths_es?.length > 0 && (
                                    <div className="pt-3 border-t border-white/10">
                                        <p className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold mb-1.5">
                                            Fortalezas destacadas
                                        </p>
                                        <ul className="space-y-1">
                                            {aiData.strengths_es.map((s, idx) => (
                                                <li key={idx} className="text-xs text-emerald-100/85 flex items-start gap-2">
                                                    <span className="text-emerald-300">✓</span>
                                                    <span>{s}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Pronunciation Focus */}
                        <div className="rounded-2xl bg-[#141622]/90 border border-white/10 p-5 space-y-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-pink-300 font-bold">
                                PRONUNCIACIÓN A MEJORAR (TOCA PARA ESCUCHAR)
                            </p>
                            {mergedPronList.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {mergedPronList.map((item, idx) => (
                                        <div key={idx} className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
                                            <button
                                                type="button"
                                                onClick={() => playWord(item.word)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/35 text-xs font-bold text-white transition-colors"
                                            >
                                                <FiVolume2 className="text-purple-300" />
                                                <span>{item.word}</span>
                                            </button>
                                            {item.phonetic_tip_es && (
                                                <p className="text-xs text-white/70 leading-relaxed">{item.phonetic_tip_es}</p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-emerald-200/90">
                                    ✓ ¡Muy buena claridad de pronunciación! No se detectaron palabras críticas con error.
                                </p>
                            )}
                        </div>

                        {/* Grammar Errors & Corrections */}
                        <div className="rounded-2xl bg-[#141622]/90 border border-white/10 p-5 space-y-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-bold">
                                ERRORES GRAMATICALES Y CORRECCIONES
                            </p>
                            {finalGrammarList.length > 0 ? (
                                <div className="space-y-2.5">
                                    {finalGrammarList.map((g, idx) => (
                                        <div key={idx} className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1.5">
                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                                {g.question_ref && (
                                                    <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px] font-bold uppercase">
                                                        {g.question_ref}
                                                    </span>
                                                )}
                                                {g.incorrect && (
                                                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 line-through">
                                                        {g.incorrect}
                                                    </span>
                                                )}
                                                {g.incorrect && g.correct && <span className="text-white/40">→</span>}
                                                {g.correct && (
                                                    <button
                                                        type="button"
                                                        onClick={() => playWord(g.correct)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-semibold transition-colors"
                                                    >
                                                        <span>{g.correct}</span>
                                                        <FiVolume2 />
                                                    </button>
                                                )}
                                            </div>
                                            {g.rule_es && <p className="text-xs text-white/75 leading-relaxed">{g.rule_es}</p>}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-xs text-emerald-200/90">
                                    ✓ No se detectaron errores gramaticales relevantes en tus respuestas.
                                </p>
                            )}
                        </div>

                        {/* Vocabulary Usage & Upgrades */}
                        {(usedVocabList.length > 0 || missedVocabList.length > 0 || finalVocabUpgrades.length > 0) && (
                            <div className="rounded-2xl bg-[#141622]/90 border border-white/10 p-5 space-y-3">
                                <p className="text-[10px] uppercase tracking-[0.2em] text-sky-300 font-bold">
                                    VOCABULARIO Y EXPRESIONES
                                </p>
                                {usedVocabList.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[10px] uppercase text-emerald-300 font-bold mr-1">Usaste:</span>
                                        {usedVocabList.map((w, i) => (
                                            <span key={i} className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-xs text-emerald-200">
                                                ✓ {w}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {missedVocabList.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-[10px] uppercase text-amber-300 font-bold mr-1">Por incorporar:</span>
                                        {missedVocabList.map((w, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => playWord(w)}
                                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-xs text-amber-200 transition-colors"
                                            >
                                                <span>{w}</span>
                                                <FiVolume2 className="text-[11px]" />
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {finalVocabUpgrades.length > 0 && (
                                    <div className="space-y-2 pt-2 border-t border-white/10">
                                        {finalVocabUpgrades.map((v, idx) => (
                                            <div key={idx} className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1 text-xs">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {v.basic_or_missing && <span className="text-white/50">{v.basic_or_missing}</span>}
                                                    {v.basic_or_missing && v.upgrade_en && <span className="text-white/30">→</span>}
                                                    {v.upgrade_en && (
                                                        <button
                                                            type="button"
                                                            onClick={() => playWord(v.upgrade_en)}
                                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 font-bold"
                                                        >
                                                            <span>{v.upgrade_en}</span>
                                                            <FiVolume2 />
                                                        </button>
                                                    )}
                                                </div>
                                                {v.example_en && (
                                                    <p className="text-white/85 italic">&ldquo;{v.example_en}&rdquo;</p>
                                                )}
                                                {v.tip_es && <p className="text-white/60">{v.tip_es}</p>}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Action Plan */}
                        {finalActionPlan.length > 0 && (
                            <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-5 space-y-2.5">
                                <p className="text-[10px] uppercase tracking-[0.2em] text-purple-300 font-bold">
                                    PLAN DE MEJORA PARA TU PRÓXIMO INTENTO
                                </p>
                                <ol className="space-y-2">
                                    {finalActionPlan.map((stepTxt, idx) => (
                                        <li key={idx} className="text-xs sm:text-sm text-white/90 flex items-start gap-2.5">
                                            <span className="w-5 h-5 rounded-full bg-purple-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                                                {idx + 1}
                                            </span>
                                            <span>{stepTxt}</span>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        )}

                        {/* Step-by-Step Breakdown */}
                        <div className="rounded-2xl bg-[#141622]/90 border border-white/10 p-5 space-y-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-white/50 font-bold">
                                DETALLE PASO A PASO
                            </p>
                            <div className="space-y-2.5">
                                {stepSummaries.map((st) => (
                                    <div key={st.idx} className="rounded-xl bg-white/5 border border-white/10 p-3.5 space-y-1.5">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-2 flex-1">
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-white/70 shrink-0 mt-0.5">
                                                    #{st.stepNum}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => playWord(st.prompt)}
                                                    className="text-left text-xs sm:text-sm font-semibold text-white hover:text-purple-200 transition-colors flex items-center gap-1.5"
                                                    title="Escuchar consigna / oración"
                                                >
                                                    <span>{st.prompt}</span>
                                                    <FiVolume2 className="shrink-0 text-purple-300" />
                                                </button>
                                            </div>
                                            <span className={`text-sm font-black shrink-0 ${st.score === null ? 'text-white/30' : st.score >= 80 ? 'text-emerald-300' : st.score >= 60 ? 'text-amber-300' : 'text-rose-300'}`}>
                                                {st.score !== null ? `${st.score}%` : '—'}
                                            </span>
                                        </div>
                                        {st.transcribed && (
                                            <p className="text-xs text-white/60 italic">Dijiste: &ldquo;{st.transcribed}&rdquo;</p>
                                        )}
                                        {st.feedback && (
                                            <p className="text-xs text-white/80 leading-relaxed">{st.feedback}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex justify-center gap-4 flex-wrap pt-2">
                            <button
                                type="button"
                                onClick={() => handleSelectActivity(selectedActivity)}
                                className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white px-8 py-3.5 rounded-full text-xs font-bold uppercase tracking-widest transition-colors"
                            >
                                <FiRefreshCw />
                                <span>PRACTICAR DE NUEVO</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleSelectActivity(null)}
                                className="border border-white/20 text-white px-10 py-3.5 rounded-full text-xs font-bold uppercase tracking-widest hover:bg-white/5 transition-colors"
                            >
                                VOLVER
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        if (activitySteps.length === 0) return null;

        const step = activitySteps[currentStepIndex];
        const { task, taskIndex, sentence, sentenceIndex } = step;
        const taskResults = results[task.id] || {};
        const sentenceResult = taskResults[sentenceIndex];
        const isSentenceRecording = isRecording && selectedTask?.id === task.id && recordingSentenceIndex === sentenceIndex;

        return (
            <div className="fixed inset-0 z-50 bg-[#0c0d12] flex flex-col justify-between items-center px-6 py-12 md:py-16 overflow-y-auto font-sans">
                {/* Background Wave Effect */}
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[300px] bg-slate-500/10 blur-[120px] rounded-full transform -rotate-12"></div>
                </div>

                {/* Top Right Arrow */}
                <button onClick={() => handleSelectActivity(null)} className="absolute top-8 right-8 z-50 p-2">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="text-white/40 hover:text-white transition-colors">
                        <line x1="17" y1="7" x2="7" y2="17"></line>
                        <polyline points="17 17 7 17 7 7"></polyline>
                    </svg>
                </button>

                {/* Top Section */}
                <div className="relative z-10 text-center max-w-3xl w-full mt-10 md:mt-20">
                    <p className="text-[10px] md:text-xs uppercase text-white/40 tracking-[0.3em] font-normal mb-8">
                        {task.task_type === 'open_question' ? 'OPEN QUESTION' : 'PRONUNCIATION'} • STEP {currentStepIndex + 1}/{activitySteps.length}
                    </p>
                    
                    <h2 className="text-4xl md:text-5xl lg:text-6xl uppercase text-white font-black leading-tight tracking-tight px-4">
                        {task.task_type === 'open_question' ? task.instruction : sentence}
                    </h2>

                    {task.task_type === 'open_question' && task.useful_words && task.useful_words.length > 0 && (
                        <div className="flex flex-wrap justify-center gap-3 mt-12 px-4">
                            {task.useful_words.map((word, wIdx) => {
                                const used = sentenceResult && sentenceResult.evaluation.used_words && sentenceResult.evaluation.used_words.includes(word);
                                return (
                                    <span key={wIdx} className={`px-5 py-2.5 rounded-full text-[11px] font-medium tracking-widest border transition-colors ${used ? 'bg-white text-black border-white' : 'bg-transparent border-white/15 text-white/50'}`}>
                                        {word}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Middle Section (Recording / Feedback) */}
                <div className="relative z-10 w-full max-w-2xl flex flex-col items-center justify-center flex-1 my-16">
                    {!sentenceResult ? (
                        <div className="flex flex-col items-center">
                            {isSentenceRecording && liveTranscript && (
                                <p className="text-white/40 italic text-sm text-center mb-10 max-w-md px-6">"{liveTranscript}"</p>
                            )}
                            <button 
                                onClick={() => isSentenceRecording ? stopRecording() : startRecording(task, sentenceIndex)} 
                                className={`w-20 h-20 rounded-full border flex items-center justify-center transition-all ${isSentenceRecording ? 'bg-white/10 border-white/30 animate-pulse' : 'bg-transparent border-white/20 hover:bg-white/5 hover:border-white/40'}`}
                            >
                                {isSentenceRecording ? (
                                    <div className="w-5 h-5 bg-white rounded-sm"></div>
                                ) : (
                                    <FiMic className="text-white text-2xl" />
                                )}
                            </button>
                            <p className="text-white/30 text-[10px] uppercase tracking-widest mt-6">
                                {isSentenceRecording ? 'TAP TO STOP' : 'TAP TO RECORD'}
                            </p>
                        </div>
                    ) : (
                        <div className="w-full bg-transparent border border-white/10 rounded-3xl p-8 md:p-10 backdrop-blur-sm">
                            <div className="flex items-start justify-between border-b border-white/10 pb-8 mb-8 gap-6">
                                <div>
                                    <p className="text-white/30 text-[10px] uppercase tracking-widest mb-2">SCORE</p>
                                    <p className="text-5xl font-black text-white leading-none">{sentenceResult.evaluation.score}<span className="text-2xl text-white/50 ml-1">%</span></p>
                                </div>
                                <div className="text-right flex-1 flex flex-col items-end">
                                    <p className="text-white/30 text-[10px] uppercase tracking-widest mb-2">HEARD</p>
                                    <p className="text-white/70 text-sm italic line-clamp-3 leading-relaxed max-w-[200px] md:max-w-xs">"{sentenceResult.attempt.transcribed_text}"</p>
                                </div>
                            </div>
                            
                            <p className="text-white/90 text-lg md:text-xl font-light leading-relaxed mb-8">
                                {sentenceResult.evaluation.feedback_text || sentenceResult.evaluation.companionMessage}
                            </p>

                            {(task.task_type === 'open_question' ? sentenceResult.evaluation.mistakes : sentenceResult.evaluation.errors)?.length > 0 && (
                                <div className="mb-8">
                                    <p className="text-white/30 text-[10px] uppercase tracking-widest mb-4">MISTAKES</p>
                                    <ul className="space-y-3">
                                        {(task.task_type === 'open_question' ? sentenceResult.evaluation.mistakes : sentenceResult.evaluation.errors).map((err, idx) => (
                                            <li key={idx} className="text-white/60 text-sm font-light flex items-start gap-3">
                                                <span className="text-white/20 mt-1.5 text-[8px] tracking-widest">ERROR</span>
                                                <span className="flex-1">{typeof err === 'string' ? err : `${err.word}: ${err.reason}`}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="mt-12 flex justify-center">
                                <button 
                                    onClick={handleNextStep}
                                    className="px-12 py-4 bg-white text-black rounded-full text-xs font-bold uppercase tracking-[0.2em] hover:bg-gray-200 transition-colors"
                                >
                                    {currentStepIndex < activitySteps.length - 1 ? 'NEXT' : 'FINISH'}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Branding */}
                <div className="relative z-10 pb-2">
                    <div className="flex items-center justify-center gap-3 text-white/20">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="12" y1="2" x2="12" y2="22"></line>
                            <line x1="2" y1="12" x2="22" y2="12"></line>
                            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
                            <line x1="4.93" y1="19.07" x2="19.07" y2="4.93"></line>
                        </svg>
                        <span className="text-sm font-normal tracking-widest">empty.</span>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-[#faf5fb] py-12 px-6 relative overflow-hidden font-sans">
            <div className="max-w-6xl mx-auto relative z-10">
                
                <div className="text-center mb-16 relative">
                    <div className="text-[#b273c2] font-black tracking-[0.2em] text-sm mb-3">
                        <EditableText textKey="pronunciation_page_badge" defaultText="AI SPEAKING PRACTICE" section="PRONUNCIATION" />
                    </div>
                    <div className="relative inline-block">
                        <h1 className="text-4xl md:text-5xl font-black leading-tight text-[#1d1d1d]">
                            <EditableText textKey="pronunciation_page_title" defaultText="EVALUACIÓN DE <span class='text-[#b273c2]'>PRONUNCIACIÓN</span>" section="PRONUNCIATION" />
                        </h1>
                    </div>
                </div>

                {errorMsg && (
                    <div className="bg-[#f5f9f5] border border-[#d9f0da] text-red-700 p-6 rounded-3xl shadow-sm mb-8 flex flex-col items-center text-center">
                        <p className="font-bold text-lg mb-4">{errorMsg}</p>
                        {errorMsg.includes('desbloquear') && (
                            <button 
                                onClick={handleBuyPack}
                                className="px-8 py-4 bg-[#b273c2] text-white rounded-full font-black uppercase tracking-widest hover:bg-[#9c63ad] transition-all shadow-lg flex items-center gap-2"
                            >
                                💳 Comprar Pack por ${selectedActivity?.price}
                            </button>
                        )}
                    </div>
                )}
                
                {/* Categorized Packs View */}

                <div className="flex justify-center mb-10">
                    <button 
                        onClick={async () => {
                            try {
                                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                                setErrorMsg('');
                                Swal.fire({
                                    title: "¡Micrófono listo!",
                                    text: "Tu navegador tiene permiso para escucharte. Ya puedes practicar.",
                                    icon: "success",
                                    confirmButtonColor: "#b273c2"
                                });
                                stream.getTracks().forEach(track => track.stop());
                            } catch (err) {
                                console.error('Mic test error:', err);
                                if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                                    setErrorMsg('❌ Permiso denegado: Haz clic en el ícono del candado (🔒) en la barra de direcciones de arriba y cambia "Micrófono" a "Permitir", luego recarga la página.');
                                } else if (err.name === 'NotFoundError') {
                                    setErrorMsg('❌ No se encontró ningún micrófono: Conecta un micrófono o revisa la configuración de sonido de Windows.');
                                } else {
                                    setErrorMsg('❌ Error al acceder al micrófono: ' + err.message);
                                }
                            }
                        }}
                        className="px-5 py-2 bg-white border border-[#e5d2ea] text-[#b273c2] rounded-full text-sm font-bold shadow-sm hover:bg-[#faf5fb] transition-colors flex items-center gap-2 cursor-pointer"
                    >
                        🎤 Probar Micrófono (Pedir Permisos)
                    </button>
                </div>

                {!selectedActivity && !selectedPackPreview ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        {courseActivities ? (
                            <div className="bg-white border border-[#f0dff3] rounded-[35px] p-8 shadow-sm mb-10 max-w-lg mx-auto text-center">
                                <h2 className="text-xl font-black uppercase text-[#1d1d1d] mb-2">
                                    Packs asignados al curso:
                                </h2>
                                <h3 className="text-[#b273c2] font-black text-2xl uppercase tracking-tighter mb-6">{courseName || 'TU CURSO'}</h3>
                                {activities.length === 0 && (
                                    <p className="text-gray-500 font-bold uppercase tracking-widest text-xs italic">
                                        No hay packs asignados a este curso.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <div className="mb-10">
                                {Object.entries(
                                    activities.reduce((acc, activity) => {
                                        const cat = activity.pack_category || 'SPEAKING PRACTICE';
                                        if (!acc[cat]) acc[cat] = [];
                                        acc[cat].push(activity);
                                        return acc;
                                    }, {})
                                ).map(([category, packs]) => (
                                    <div key={category} className="mb-12">
                                        <h3 className="text-2xl font-black uppercase tracking-widest text-[#1d1d1d] mb-6 border-b border-[#f0dff3] pb-2">
                                            {category}
                                        </h3>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {packs.map(activity => {
                                                const access = accessMap[activity.id];
                                                const isLocked = activity.price > 0 && access && access.accessType === 'locked';

                                                const handleCardClick = () => {
                                                    if (isLocked) {
                                                        Swal.fire({
                                                            title: '🔒 Pack Bloqueado',
                                                            html: `Has agotado tu prueba gratuita de este pack.<br/><br/><strong>Desbloquealo por $${activity.price} para acceso ilimitado.</strong>`,
                                                            icon: 'warning',
                                                            showCancelButton: true,
                                                            confirmButtonText: '💳 Comprar Pack',
                                                            cancelButtonText: 'Cancelar',
                                                            confirmButtonColor: '#b273c2',
                                                            cancelButtonColor: '#6b7280',
                                                            background: '#fff',
                                                        }).then(result => {
                                                            if (result.isConfirmed) {
                                                                dispatch(Add({
                                                                    ProductId: `ai-${activity.id}`,
                                                                    id: `ai-pack-${activity.id}`,
                                                                    title: activity.title,
                                                                    price: Number(activity.price),
                                                                    precioAlPublico: Number(activity.price),
                                                                    precioMayorista: Number(activity.price),
                                                                    image: "https://ik.imagekit.io/yryz026j5/pngtree-ai-artificial-intelligence-icon-png-image_6565152-removebg-preview_H_w4E1c_X.png",
                                                                    quantity: 1,
                                                                    color: "unico",
                                                                    storage: "unico",
                                                                    esInfoproducto: true
                                                                }));
                                                                navigate('/cart');
                                                            }
                                                        });
                                                    } else {
                                                        setSelectedPackPreview(activity);
                                                    }
                                                };

                                                const renderAccessBadge = () => {
                                                    if (!activity.price || activity.price <= 0) return null;
                                                    if (!access) return (
                                                        <span className="ml-auto text-xs font-black uppercase tracking-widest bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                                            🔒 Paid (${activity.price})
                                                        </span>
                                                    );
                                                    if (access.accessType === 'course') return (
                                                        <span className="ml-auto text-xs font-black uppercase tracking-widest bg-green-100 text-green-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                                            ✅ En tu curso
                                                        </span>
                                                    );
                                                    if (access.accessType === 'direct') return (
                                                        <span className="ml-auto text-xs font-black uppercase tracking-widest bg-green-100 text-green-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                                            ✅ Desbloqueado
                                                        </span>
                                                    );
                                                    if (access.accessType === 'trial') return (
                                                        <span className="ml-auto text-xs font-black uppercase tracking-widest bg-amber-100 text-amber-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                                            ⚡ Prueba — {access.attemptsLeft ?? 2} restantes
                                                        </span>
                                                    );
                                                    if (access.accessType === 'locked') return (
                                                        <span className="ml-auto text-xs font-black uppercase tracking-widest bg-red-100 text-red-700 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                                            🔒 Bloqueado
                                                        </span>
                                                    );
                                                    return null;
                                                };

                                                return (
                                                <motion.div 
                                                    whileHover={{ y: -5 }}
                                                    key={activity.id} 
                                                    onClick={handleCardClick}
                                                    className={`bg-white/40 backdrop-blur-xl border shadow-[inset_0_1px_2px_rgba(255,255,255,0.8),_0_10px_30px_rgba(0,0,0,0.05)] p-8 rounded-[35px] cursor-pointer transition-all flex flex-col justify-between ${
                                                        isLocked
                                                            ? 'border-red-200 opacity-80'
                                                            : 'border-white/50 hover:border-[#b273c2]'
                                                    }`}
                                                >
                                                    <div>
                                                        <div className="flex items-center gap-4 mb-4">
                                                            <div className="bg-[#f8f3f6] p-4 rounded-2xl text-[#b273c2]">
                                                                <FiFolder size={28} />
                                                            </div>
                                                            <h3 className="font-black text-2xl text-[#1d1d1d] tracking-tight">{activity.title}</h3>
                                                            {renderAccessBadge()}
                                                        </div>
                                                        {activity.description && <p className="text-sm text-gray-500 line-clamp-3 leading-relaxed">{activity.description}</p>}
                                                    </div>
                                                    <div className="mt-6 pt-6 border-t border-[#f8f3f6] flex justify-between items-center gap-3">
                                                        <span className="text-xs font-bold uppercase tracking-widest text-[#b273c2] bg-[#f8f3f6] px-4 py-2 rounded-full shrink-0">
                                                            {activity.PronunciationTasks?.length || 0} Ejercicios
                                                        </span>
                                                        <div className="flex items-center gap-2 justify-end flex-wrap">
                                                            {/* Buy button — visible for ALL users on paid packs */}
                                                            {activity.price > 0 && (access?.accessType !== 'course' && access?.accessType !== 'direct') && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        dispatch(Add({
                                                                            ProductId: `ai-${activity.id}`,
                                                                            id: `ai-pack-${activity.id}`,
                                                                            title: activity.title,
                                                                            price: Number(activity.price),
                                                                            precioAlPublico: Number(activity.price),
                                                                            precioMayorista: Number(activity.price),
                                                                            image: "https://ik.imagekit.io/yryz026j5/pngtree-ai-artificial-intelligence-icon-png-image_6565152-removebg-preview_H_w4E1c_X.png",
                                                                            quantity: 1,
                                                                            color: "unico",
                                                                            storage: "unico",
                                                                            esInfoproducto: true
                                                                        }));
                                                                        Swal.fire({
                                                                            title: "¡Pack Agregado!",
                                                                            text: `${activity.title} se añadió al carrito.`,
                                                                            icon: "success",
                                                                            confirmButtonColor: "#b273c2",
                                                                            confirmButtonText: "Ir al carrito"
                                                                        }).then(r => { if (r.isConfirmed) navigate('/cart'); });
                                                                    }}
                                                                    className="text-xs font-black uppercase tracking-widest bg-[#b273c2] text-white px-3 py-2 rounded-full hover:bg-[#9c63ad] transition-colors shadow-sm flex items-center gap-1 whitespace-nowrap"
                                                                >
                                                                    💳 Comprar ${activity.price}
                                                                </button>
                                                            )}
                                                            <span className={`font-black text-sm uppercase tracking-widest hover:underline ${
                                                                isLocked ? 'text-red-500' : 'text-[#b273c2]'
                                                            }`}>
                                                                {isLocked ? '🔒 Bloqueado' : `Entrar ${activity.price > 0 && access?.accessType === 'trial' ? '(Prueba)' : ''} →`}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </motion.div>
                ) : selectedPackPreview && !selectedActivity ? (
                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                        <div className="flex justify-between items-end mb-8 relative">
                            <button 
                                onClick={() => setSelectedPackPreview(null)} 
                                className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-[#b273c2] transition-colors bg-white px-6 py-3 rounded-full shadow-sm border border-[#f0dff3]"
                            >
                                <FiArrowLeft size={16} /> Volver a Packs
                            </button>
                        </div>
                        <div className="bg-white p-8 rounded-[35px] shadow-sm border border-[#f1dff3] mb-10 text-center relative max-w-3xl mx-auto">
                            <div className="bg-[#f8f3f6] w-24 h-24 mx-auto rounded-3xl flex items-center justify-center text-[#b273c2] mb-6 shadow-sm">
                                <FiFolder size={40} />
                            </div>
                            <div className="inline-block mb-4">
                                {accessMap[selectedPackPreview.id]?.accessType === 'locked' && (
                                    <span className="text-xs font-black uppercase tracking-widest bg-red-100 text-red-700 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                        🔒 Bloqueado
                                    </span>
                                )}
                                {accessMap[selectedPackPreview.id]?.accessType === 'direct' && (
                                    <span className="text-xs font-black uppercase tracking-widest bg-green-100 text-green-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                        ✅ Desbloqueado
                                    </span>
                                )}
                                {accessMap[selectedPackPreview.id]?.accessType === 'course' && (
                                    <span className="text-xs font-black uppercase tracking-widest bg-green-100 text-green-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                        ✅ En tu curso
                                    </span>
                                )}
                                {accessMap[selectedPackPreview.id]?.accessType === 'trial' && (
                                    <span className="text-xs font-black uppercase tracking-widest bg-amber-100 text-amber-800 px-3 py-1 rounded-full flex items-center gap-1 shadow-sm">
                                        ⚡ Prueba
                                    </span>
                                )}
                            </div>
                            <h2 className="text-4xl font-black text-[#1d1d1d] tracking-tight mb-4">{selectedPackPreview.title}</h2>
                            {selectedPackPreview.description && <p className="text-gray-600 text-lg mb-8">{selectedPackPreview.description}</p>}
                            
                            <div className="mb-8 text-left bg-gray-50 p-6 rounded-3xl border border-gray-100">
                                <h3 className="text-sm font-black uppercase tracking-widest text-gray-500 mb-4">Ejercicios Incluidos ({selectedPackPreview.PronunciationTasks?.length || 0})</h3>
                                <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-2">
                                    {selectedPackPreview.PronunciationTasks?.map((task, idx) => (
                                        <div key={idx} className="bg-white p-4 rounded-xl border border-gray-100 flex gap-4 items-center">
                                            <div className="w-8 h-8 shrink-0 bg-[#f8f3f6] text-[#b273c2] rounded-full flex items-center justify-center font-bold text-xs">{idx + 1}</div>
                                            <div>
                                                <p className="font-bold text-gray-800">{task.title}</p>
                                                {task.instruction && <p className="text-xs text-gray-500">{task.instruction}</p>}
                                            </div>
                                        </div>
                                    ))}
                                    {(!selectedPackPreview.PronunciationTasks || selectedPackPreview.PronunciationTasks.length === 0) && (
                                        <p className="text-sm text-gray-400 italic">No hay ejercicios cargados en este pack.</p>
                                    )}
                                </div>
                            </div>
                            
                            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                                {selectedPackPreview.price > 0 && accessMap[selectedPackPreview.id]?.accessType !== 'course' && accessMap[selectedPackPreview.id]?.accessType !== 'direct' && (
                                    <button
                                        onClick={() => {
                                            dispatch(Add({
                                                ProductId: `ai-${selectedPackPreview.id}`,
                                                id: `ai-pack-${selectedPackPreview.id}`,
                                                title: selectedPackPreview.title,
                                                price: Number(selectedPackPreview.price),
                                                precioAlPublico: Number(selectedPackPreview.price),
                                                precioMayorista: Number(selectedPackPreview.price),
                                                image: "https://ik.imagekit.io/yryz026j5/pngtree-ai-artificial-intelligence-icon-png-image_6565152-removebg-preview_H_w4E1c_X.png",
                                                quantity: 1,
                                                color: "unico",
                                                storage: "unico",
                                                esInfoproducto: true
                                            }));
                                            Swal.fire({
                                                title: "¡Pack Agregado!",
                                                text: `${selectedPackPreview.title} se añadió al carrito.`,
                                                icon: "success",
                                                confirmButtonColor: "#b273c2",
                                                confirmButtonText: "Ir al carrito"
                                            }).then(r => { if (r.isConfirmed) navigate('/cart'); });
                                        }}
                                        className="w-full sm:w-auto px-8 py-4 bg-white border-2 border-[#b273c2] text-[#b273c2] rounded-full font-black uppercase tracking-widest hover:bg-[#faf5fb] transition-all shadow-sm flex items-center justify-center gap-2"
                                    >
                                        💳 Comprar ${selectedPackPreview.price}
                                    </button>
                                )}
                                {(accessMap[selectedPackPreview.id]?.accessType !== 'locked' || selectedPackPreview.price <= 0 || !selectedPackPreview.price) && (
                                    <button
                                        onClick={() => handleSelectActivity(selectedPackPreview)}
                                        className="w-full sm:w-auto px-10 py-4 bg-[#b273c2] text-white rounded-full font-black uppercase tracking-widest hover:bg-[#9c63ad] transition-all shadow-lg flex items-center justify-center gap-2"
                                    >
                                        Comenzar Práctica →
                                    </button>
                                )}
                            </div>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
                        <div className="flex justify-between items-end mb-8 relative">
                            <button 
                                onClick={() => handleSelectActivity(null)} 
                                className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-[#b273c2] transition-colors bg-white px-6 py-3 rounded-full shadow-sm border border-[#f0dff3]"
                            >
                                <FiArrowLeft size={16} /> Volver al Detalle
                            </button>
                        </div>

                        <div className="bg-white p-8 rounded-[35px] shadow-sm border border-[#f1dff3] mb-10 text-center relative">
                            <h2 className="text-3xl font-black text-[#1d1d1d] tracking-tight mb-3">{selectedActivity.title}</h2>
                            {selectedActivity.description && <p className="text-gray-600 text-lg">{selectedActivity.description}</p>}
                        </div>

                        <div className="space-y-12 mb-10">
                            {renderActiveStep()}
                        </div>
                    </motion.div>
                )}

                {loadingResult && (
                    <div className="fixed bottom-10 left-1/2 transform -translate-x-1/2 bg-white/40 backdrop-blur-3xl border border-white/60 shadow-[inset_0_1px_2px_rgba(255,255,255,0.9),_0_20px_40px_rgba(0,0,0,0.15)] px-8 py-4 rounded-full flex items-center gap-4 z-50">
                        <div className="w-6 h-6 border-2 border-[#e8d1ed] border-t-[#b273c2] rounded-full animate-spin"></div>
                        <span className="font-bold text-gray-800">Evaluando con IA...</span>
                    </div>
                )}
            </div>

            {/* Global/Floating Stickman State */}
            <AnimatePresence>
                {activeStickmanLocation === 'floating' && (
                    <StickmanWithBubble 
                        mood={mascotMood} 
                        context={companionContext} 
                        layoutId="stickman" 
                        className={`fixed right-10 md:right-16 z-50 transform -translate-y-1/2 top-[calc(50%+300px)]`} 
                        bubblePosition="left"
                    />
                )}
            </AnimatePresence>
        </div>
    );
};

export default StudentPronunciation;
