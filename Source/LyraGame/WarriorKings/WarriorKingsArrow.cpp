// A flying arrow loosed by a Benin bow.

#include "WarriorKings/WarriorKingsArrow.h"

#include "Engine/Texture2D.h"
#include "ImageUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"
#include "WarriorKings/WarriorKingsInvader.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsArrow)

namespace
{
	FString FindArrowFile(const TCHAR* FileName)
	{
		const FString Relative = FString(TEXT("WarriorKings/Runtime")) / FileName;
		const TArray<FString> Roots = {
			FPaths::ProjectContentDir(),
			FPaths::ProjectDir() / TEXT("Content"),
			FPaths::LaunchDir() / TEXT("Lyra/Content"),
			FPaths::LaunchDir() / TEXT("Content")
		};
		for (const FString& Root : Roots)
		{
			const FString Candidate = Root / Relative;
			if (FPaths::FileExists(Candidate))
			{
				return Candidate;
			}
		}
		return FString();
	}
}

AWarriorKingsArrow::AWarriorKingsArrow()
{
	PrimaryActorTick.bCanEverTick = true;
	USceneComponent* Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);
}

void AWarriorKingsArrow::Launch(const FVector& Start, const FVector& Direction, float InDamage)
{
	Damage = InDamage;
	const FVector Aim = Direction.GetSafeNormal();
	Velocity = Aim * 3200.0f;
	SetActorLocation(Start);
	SetActorRotation(Aim.Rotation());
	BuildArrowMesh();
}

void AWarriorKingsArrow::BuildArrowMesh()
{
	if (ArrowMesh != nullptr)
	{
		return;
	}

	TArray<FVector> Positions;
	TArray<FVector2D> TexCoords;
	TArray<FVector> Vertices;
	TArray<FVector> Normals;
	TArray<FVector2D> UVs;
	TArray<int32> Triangles;

	const FString ObjPath = FindArrowFile(TEXT("Arrow.obj"));
	TArray<FString> Lines;
	if (!ObjPath.IsEmpty() && FFileHelper::LoadFileToStringArray(Lines, *ObjPath))
	{
		for (const FString& Line : Lines)
		{
			if (Line.StartsWith(TEXT("v ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 4)
				{
					const float X = FCString::Atof(*Parts[1]);
					const float Y = FCString::Atof(*Parts[2]);
					const float Z = FCString::Atof(*Parts[3]);
					// OBJ tip points down -Z from the nock. Turn that into Unreal forward.
					Positions.Add(FVector(-Z, X, Y) * 100.0f);
				}
			}
			else if (Line.StartsWith(TEXT("vt ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 3)
				{
					TexCoords.Add(FVector2D(FCString::Atof(*Parts[1]), 1.0f - FCString::Atof(*Parts[2])));
				}
			}
			else if (Line.StartsWith(TEXT("f ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				TArray<int32> CornerIds;
				for (int32 PartIndex = 1; PartIndex < Parts.Num(); ++PartIndex)
				{
					TArray<FString> Ids;
					Parts[PartIndex].ParseIntoArray(Ids, TEXT("/"), false);
					const int32 PositionIndex = FCString::Atoi(*Ids[0]) - 1;
					int32 UvIndex = INDEX_NONE;
					if (Ids.Num() > 1 && !Ids[1].IsEmpty())
					{
						UvIndex = FCString::Atoi(*Ids[1]) - 1;
					}
					if (!Positions.IsValidIndex(PositionIndex))
					{
						continue;
					}
					CornerIds.Add(Vertices.Num());
					Vertices.Add(Positions[PositionIndex]);
					UVs.Add(TexCoords.IsValidIndex(UvIndex) ? TexCoords[UvIndex] : FVector2D::ZeroVector);
					Normals.Add(FVector::UpVector);
				}
				for (int32 Corner = 1; Corner + 1 < CornerIds.Num(); ++Corner)
				{
					Triangles.Add(CornerIds[0]);
					Triangles.Add(CornerIds[Corner + 1]);
					Triangles.Add(CornerIds[Corner]);
				}
			}
		}
	}

	ArrowMesh = NewObject<UProceduralMeshComponent>(this);
	ArrowMesh->SetupAttachment(GetRootComponent());
	ArrowMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	ArrowMesh->RegisterComponent();

	if (Vertices.Num() >= 3 && Triangles.Num() >= 3)
	{
		for (FVector& Normal : Normals)
		{
			Normal = FVector::ZeroVector;
		}
		for (int32 Index = 0; Index + 2 < Triangles.Num(); Index += 3)
		{
			const FVector Face = FVector::CrossProduct(
				Vertices[Triangles[Index + 1]] - Vertices[Triangles[Index]],
				Vertices[Triangles[Index + 2]] - Vertices[Triangles[Index]]).GetSafeNormal();
			Normals[Triangles[Index]] += Face;
			Normals[Triangles[Index + 1]] += Face;
			Normals[Triangles[Index + 2]] += Face;
		}
		for (FVector& Normal : Normals)
		{
			Normal = Normal.GetSafeNormal();
		}

		TArray<FLinearColor> Colors;
		TArray<FProcMeshTangent> Tangents;
		Colors.Init(FLinearColor::White, Vertices.Num());
		ArrowMesh->CreateMeshSection_LinearColor(0, Vertices, Triangles, Normals, UVs, Colors, Tangents, false);

		const FString TexturePath = FindArrowFile(TEXT("Arrow.png"));
		UTexture2D* Texture = TexturePath.IsEmpty() ? nullptr : FImageUtils::ImportFileAsTexture2D(TexturePath);
		UMaterialInterface* WeaponMaterial = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Weapons/Generic/Materials/M_Weapon.M_Weapon"));
		if (Texture != nullptr && WeaponMaterial != nullptr)
		{
			Texture->SRGB = true;
			Texture->UpdateResource();
			Texture->AddToRoot();
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(WeaponMaterial, this))
			{
				Mid->SetTextureParameterValue(TEXT("Albedo"), Texture);
				Mid->SetTextureParameterValue(TEXT("BaseColor"), Texture);
				ArrowMesh->SetMaterial(0, Mid);
			}
		}
	}
}

void AWarriorKingsArrow::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	LifeRemaining -= DeltaSeconds;
	const FVector Start = GetActorLocation();
	const FVector End = Start + Velocity * DeltaSeconds;
	SetActorLocation(End);

	TArray<AActor*> Found;
	UGameplayStatics::GetAllActorsOfClass(GetWorld(), AWarriorKingsInvader::StaticClass(), Found);
	for (AActor* Actor : Found)
	{
		AWarriorKingsInvader* Invader = Cast<AWarriorKingsInvader>(Actor);
		if (Invader == nullptr || Invader->IsDefeated())
		{
			continue;
		}
		const FVector Closest = FMath::ClosestPointOnSegment(Invader->GetActorLocation(), Start, End);
		if (FVector::Dist(Closest, Invader->GetActorLocation()) <= 70.0f)
		{
			Invader->ReceiveBladeHit(Damage);
			Destroy();
			return;
		}
	}

	if (LifeRemaining <= 0.0f || End.Z < -200.0f)
	{
		Destroy();
	}
}
