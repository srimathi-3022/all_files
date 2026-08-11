#!/usr/bin/env python3
"""
Minimal test to validate SLM connectivity
"""
import asyncio
import httpx
import json

async def test_minimal_extraction():
    """Test with minimal input"""
    print("🔍 MINIMAL SLM CONNECTIVITY TEST")
    print("=" * 40)
    
    # Very simple test data
    simple_text = "Patient: 123 Smith, John\nDoctor: Dr. Jones\n99213 2024-12-31 1 150.00 Z00.00"
    
    prompt = f"Extract patient data as JSON array from: {simple_text}\nJSON:"
    
    async with httpx.AsyncClient(timeout=30) as client:
        payload = {
            "model": "qwen3:1.7b",
            "prompt": prompt,
            "stream": False,
            "format": "json",
            "options": {
                "num_predict": 500,
                "num_ctx": 1000,
                "temperature": 0.3
            }
        }
        
        try:
            print("📡 Sending request to SLM...")
            response = await client.post("http://localhost:11434/api/generate", json=payload)
            response.raise_for_status()
            
            result = response.json()
            raw_output = result.get("response", "")
            
            print(f"✅ SLM Response received: {len(raw_output)} chars")
            print(f"Response: {raw_output}")
            
            return True
            
        except Exception as e:
            print(f"❌ SLM Error: {e}")
            return False

async def main():
    success = await test_minimal_extraction()
    if success:
        print("\n✅ SLM is responding - the issue may be prompt complexity")
    else:
        print("\n❌ SLM connectivity issue - check if Ollama is running")
    return success

if __name__ == "__main__":
    asyncio.run(main())